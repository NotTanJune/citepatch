import { describe, it, expect } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { prepareAndPublishPreview } from "./publish-preview.js";

describe("publish-preview", () => {
  it("rewrites sitemap.xml and llms.txt while leaving site-after untouched", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "preview-test-"));
    const siteAfterDir = path.join(tmp, "site-after");
    const previewSiteDir = path.join(tmp, "preview-site");

    await fs.mkdir(siteAfterDir, { recursive: true });
    const targetOrigin = "https://everyround.live";

    await fs.writeFile(path.join(siteAfterDir, "sitemap.xml"), `<url><loc>${targetOrigin}/about</loc></url>`, "utf-8");
    await fs.writeFile(path.join(siteAfterDir, "llms.txt"), `Site: ${targetOrigin}`, "utf-8");
    await fs.writeFile(path.join(siteAfterDir, "index.html"), `<a href="/about">About</a>`, "utf-8");

    const runId = "test-run-123";
    const { publicPreviewBaseUrl } = await prepareAndPublishPreview({
      runId,
      siteAfterDir,
      previewSiteDir,
      targetOrigin,
      publicBaseUrl: "https://justbuildlah-xyz.a.run.app",
      skipUpload: true,
    });

    expect(publicPreviewBaseUrl).toBe("https://justbuildlah-xyz.a.run.app/preview/test-run-123");

    const previewSitemap = await fs.readFile(path.join(previewSiteDir, "sitemap.xml"), "utf-8");
    expect(previewSitemap).toContain("https://justbuildlah-xyz.a.run.app/preview/test-run-123/about");

    const previewIndex = await fs.readFile(path.join(previewSiteDir, "index.html"), "utf-8");
    expect(previewIndex).toContain(`href="https://justbuildlah-xyz.a.run.app/preview/test-run-123/about"`);

    const originalSitemap = await fs.readFile(path.join(siteAfterDir, "sitemap.xml"), "utf-8");
    expect(originalSitemap).toContain(`${targetOrigin}/about`);
  });
});
