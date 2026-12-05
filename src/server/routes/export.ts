import { Hono } from "hono";
import path from "node:path";
import fs from "node:fs/promises";
import archiver from "archiver";
import { Readable } from "node:stream";

export const exportRouter = new Hono();

exportRouter.get("/runs/:id/download.diff", async (c) => {
  const runId = c.req.param("id");
  if (!runId || !/^[\w.-]+$/.test(runId) || runId.includes("..")) {
    return c.text("Invalid run ID", 400);
  }

  const diffPath = path.resolve(process.cwd(), "runs", runId, "patch.diff");
  try {
    const diffContent = await fs.readFile(diffPath, "utf-8");
    c.header("Content-Type", "text/x-diff; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="${runId}-visibility-patch.diff"`);
    return c.body(diffContent);
  } catch (err) {
    return c.text("Patch diff not found", 404);
  }
});

exportRouter.get("/runs/:id/download.zip", async (c) => {
  const runId = c.req.param("id");
  if (!runId || !/^[\w.-]+$/.test(runId) || runId.includes("..")) {
    return c.text("Invalid run ID", 400);
  }

  const runDir = path.resolve(process.cwd(), "runs", runId);
  const diffPath = path.join(runDir, "patch.diff");
  const siteAfterDir = path.join(runDir, "site-after");
  const summaryPath = path.join(runDir, "patch-summary.json");
  const metaPath = path.join(runDir, "meta.json");

  try {
    await fs.access(diffPath);
  } catch {
    return c.text("Run artifacts not ready", 404);
  }

  c.header("Content-Type", "application/zip");
  c.header("Content-Disposition", `attachment; filename="${runId}-visibility-bundle.zip"`);

  const archive = archiver("zip", { zlib: { level: 9 } });
  
  // Create readable stream from archiver
  const stream = new Readable({
    read() {}
  });

  archive.on("data", (chunk) => stream.push(chunk));
  archive.on("end", () => stream.push(null));
  archive.on("error", (err) => stream.destroy(err));

  // Add patch.diff
  archive.file(diffPath, { name: "patch.diff" });

  // Add site-after files
  try {
    const files = await getFilesRecursive(siteAfterDir);
    for (const file of files) {
      const rel = path.relative(siteAfterDir, file);
      archive.file(file, { name: path.join("site-after", rel) });
    }
  } catch {}

  // Add VERIFICATION.md summary
  let baselineScore = "N/A";
  let afterScore = "N/A";
  try {
    const metaData = JSON.parse(await fs.readFile(metaPath, "utf-8"));
    baselineScore = metaData.baselineScore ?? "N/A";
    afterScore = metaData.afterScore ?? "N/A";
  } catch {}

  const verificationMd = `# Visibility Verification Report
Run ID: ${runId}
Baseline Score: ${baselineScore}
After Score: ${afterScore}

Claim: The site became easier for AI answers to use and cite.
`;
  archive.append(verificationMd, { name: "VERIFICATION.md" });

  archive.finalize();

  return c.body(stream as any);
});

async function getFilesRecursive(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await getFilesRecursive(fullPath)));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}
