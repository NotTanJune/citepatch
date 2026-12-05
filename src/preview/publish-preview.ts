import fs from "node:fs/promises";
import path from "node:path";
import { Storage } from "@google-cloud/storage";

export interface PublishPreviewOptions {
  runId: string;
  siteAfterDir: string;
  previewSiteDir: string;
  targetOrigin: string;
  publicBaseUrl?: string;
  bucketName?: string;
  storage?: Storage;
  skipUpload?: boolean;
}

export async function prepareAndPublishPreview(options: PublishPreviewOptions): Promise<{ publicPreviewBaseUrl: string }> {
  const {
    runId,
    siteAfterDir,
    previewSiteDir,
    targetOrigin,
    publicBaseUrl = process.env.PUBLIC_BASE_URL,
    bucketName = process.env.PREVIEW_GCS_BUCKET || "justbuildlah-previews",
    storage = new Storage(),
    skipUpload = process.env.NODE_ENV === "test",
  } = options;

  await fs.rm(previewSiteDir, { recursive: true, force: true });
  await fs.mkdir(path.dirname(previewSiteDir), { recursive: true });
  await cpR(siteAfterDir, previewSiteDir);

  let publicPreviewBaseUrl: string;
  const isCloudRun = publicBaseUrl && publicBaseUrl.startsWith("https://");

  if (isCloudRun) {
    const cleanBase = publicBaseUrl.replace(/\/$/, "");
    publicPreviewBaseUrl = `${cleanBase}/preview/${runId}`;
  } else {
    publicPreviewBaseUrl = `https://storage.googleapis.com/${bucketName}/runs/${runId}`;
    if (!skipUpload) {
      await uploadDirectoryToGcs(previewSiteDir, bucketName, `runs/${runId}`, storage);
    }
  }

  await rewritePreviewFiles(previewSiteDir, targetOrigin, publicPreviewBaseUrl);

  return { publicPreviewBaseUrl };
}

async function cpR(src: string, dest: string) {
  const entries = await fs.readdir(src, { withFileTypes: true });
  await fs.mkdir(dest, { recursive: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await cpR(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function rewritePreviewFiles(dir: string, targetOrigin: string, previewBaseUrl: string) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await rewritePreviewFiles(fullPath, targetOrigin, previewBaseUrl);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if ([".html", ".xml", ".txt", ".json", ".md", ".js", ".css"].includes(ext)) {
        let content = await fs.readFile(fullPath, "utf-8");

        if (entry.name === "sitemap.xml" || entry.name === "llms.txt" || ext === ".html") {
          content = content.replaceAll(targetOrigin, previewBaseUrl);
        }

        if (ext === ".html") {
          content = content.replace(/href="\/(?!\/)/g, `href="${previewBaseUrl}/`);
          content = content.replace(/href='\/(?!\/)/g, `href='${previewBaseUrl}/`);
        }

        await fs.writeFile(fullPath, content, "utf-8");
      }
    }
  }
}

async function uploadDirectoryToGcs(localDir: string, bucketName: string, destinationPrefix: string, storage: Storage) {
  const bucket = storage.bucket(bucketName);
  const files = await getFilesRecursive(localDir);
  for (const file of files) {
    const relativePath = path.relative(localDir, file);
    const destination = `${destinationPrefix}/${relativePath}`;
    let contentType = "application/octet-stream";
    if (file.endsWith(".html")) contentType = "text/html; charset=utf-8";
    else if (file.endsWith(".txt") || file.endsWith(".md")) contentType = "text/plain; charset=utf-8";
    else if (file.endsWith(".xml")) contentType = "application/xml";
    else if (file.endsWith(".json")) contentType = "application/json";
    else if (file.endsWith(".css")) contentType = "text/css";
    else if (file.endsWith(".js")) contentType = "application/javascript";

    await bucket.upload(file, {
      destination,
      contentType,
    });
  }
}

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
