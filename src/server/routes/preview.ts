import { Hono } from "hono";
import path from "node:path";
import fs from "node:fs/promises";

export const previewRouter = new Hono();

previewRouter.get("/:runId/*", async (c) => {
  const runId = c.req.param("runId");
  const wildcard = c.req.param("*") || "";

  if (!runId || !/^[\w.-]+$/.test(runId) || runId.includes("..")) {
    return c.text("Invalid run ID", 400);
  }

  const previewSiteDir = path.resolve(process.cwd(), "runs", runId, "preview-site");
  
  let targetPath = path.resolve(previewSiteDir, wildcard);
  if (!targetPath.startsWith(previewSiteDir)) {
    return c.text("Forbidden", 400);
  }

  try {
    let stats = await fs.stat(targetPath).catch(() => null);

    if (!stats) {
      if (await fs.stat(targetPath + ".html").catch(() => null)) {
        targetPath += ".html";
        stats = await fs.stat(targetPath);
      } else if (await fs.stat(path.join(targetPath, "index.html")).catch(() => null)) {
        targetPath = path.join(targetPath, "index.html");
        stats = await fs.stat(targetPath);
      } else {
        const indexPath = path.join(previewSiteDir, "index.html");
        if (await fs.stat(indexPath).catch(() => null)) {
          targetPath = indexPath;
          stats = await fs.stat(targetPath);
        } else {
          return c.text("Not found", 404);
        }
      }
    }

    if (stats.isDirectory()) {
      targetPath = path.join(targetPath, "index.html");
      stats = await fs.stat(targetPath).catch(() => null);
      if (!stats || !stats.isFile()) {
        return c.text("Not found", 404);
      }
    }

    const ext = path.extname(targetPath).toLowerCase();
    let contentType = "application/octet-stream";
    if (ext === ".html") contentType = "text/html; charset=utf-8";
    else if (ext === ".xml") contentType = "application/xml";
    else if (ext === ".txt" || ext === ".md") contentType = "text/plain; charset=utf-8";
    else if (ext === ".json") contentType = "application/json";
    else if (ext === ".css") contentType = "text/css";
    else if (ext === ".js") contentType = "application/javascript";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
    else if (ext === ".svg") contentType = "image/svg+xml";

    const content = await fs.readFile(targetPath);
    c.header("Content-Type", contentType);
    c.header("X-Robots-Tag", "noindex");
    return c.body(content);
  } catch (err) {
    return c.text("Not found", 404);
  }
});
