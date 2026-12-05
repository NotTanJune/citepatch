import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import fs from "node:fs/promises";
import path from "node:path";
import { previewRouter } from "./routes/preview.js";
import { exportRouter } from "./routes/export.js";

describe("export and preview routes", () => {
  it("serves preview files and blocks path traversal", async () => {
    const runId = "test-run-route";
    const previewSiteDir = path.resolve(process.cwd(), "runs", runId, "preview-site");
    await fs.mkdir(previewSiteDir, { recursive: true });
    await fs.writeFile(path.join(previewSiteDir, "index.html"), "<h1>Preview Index</h1>", "utf-8");

    const app = new Hono();
    app.route("/preview", previewRouter);
    app.route("/api", exportRouter);

    const res = await app.request(`/preview/${runId}/index.html`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Preview Index");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");

    const badRes = await app.request(`/preview/${runId}/../../package.json`);
    expect([400, 404]).toContain(badRes.status);

    await fs.rm(path.resolve(process.cwd(), "runs", runId), { recursive: true, force: true });
  });

  it("serves download.diff and download.zip", async () => {
    const runId = "test-run-export";
    const runDir = path.resolve(process.cwd(), "runs", runId);
    await fs.mkdir(runDir, { recursive: true });
    await fs.writeFile(path.join(runDir, "patch.diff"), "diff --git a/foo b/foo", "utf-8");
    await fs.mkdir(path.join(runDir, "site-after"), { recursive: true });
    await fs.writeFile(path.join(runDir, "site-after", "index.html"), "hello", "utf-8");

    const app = new Hono();
    app.route("/api", exportRouter);

    const diffRes = await app.request(`/api/runs/${runId}/download.diff`);
    expect(diffRes.status).toBe(200);
    expect(await diffRes.text()).toContain("diff --git");
    expect(diffRes.headers.get("Content-Type")).toContain("text/x-diff");

    const zipRes = await app.request(`/api/runs/${runId}/download.zip`);
    expect(zipRes.status).toBe(200);
    expect(zipRes.headers.get("Content-Type")).toBe("application/zip");

    await fs.rm(runDir, { recursive: true, force: true });
  });
});
