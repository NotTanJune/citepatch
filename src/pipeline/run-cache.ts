import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { RunEvent, RunEventBus } from "./events.js";

export interface CachedRunBundle {
  domainKey: string;
  targetOrigin: string;
  fingerprint: string;
  cachedAt: string;
  baselineScore: number;
  afterScore: number;
  previewUrl: string;
  events: RunEvent[];
  artifacts: Record<string, string>;
  previewFiles: Record<string, string>;
}

const CACHE_DIR = path.resolve(process.cwd(), "runs", "_cache");

export function toDomainKey(targetOrigin: string): string {
  try {
    const u = new URL(targetOrigin);
    return u.hostname.toLowerCase().replace(/^www\./, "").replace(/[^a-z0-9.-]/g, "_");
  } catch {
    return targetOrigin.toLowerCase().replace(/[^a-z0-9.-]/g, "_");
  }
}

export async function computeSiteFingerprint(targetOrigin: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(targetOrigin, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "CitePatch-CacheCheck/1.0" },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();
    // Normalize dynamic nonces/timestamps/whitespace so minor noise does not bust cache
    const normalized = html
      .replace(/nonce="[^"]*"/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    return crypto.createHash("sha256").update(normalized).digest("hex");
  } catch {
    return null;
  }
}

async function getGcsBucket() {
  const bucketName = process.env.PREVIEW_GCS_BUCKET;
  if (!bucketName) return null;
  try {
    const { Storage } = await import("@google-cloud/storage");
    const storage = new Storage();
    return storage.bucket(bucketName);
  } catch {
    return null;
  }
}

async function collectDirFiles(dirPath: string, baseDir = dirPath): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        Object.assign(out, await collectDirFiles(full, baseDir));
      } else if (entry.isFile()) {
        const rel = path.relative(baseDir, full);
        const content = await fs.readFile(full, "utf-8");
        out[rel] = content;
      }
    }
  } catch {}
  return out;
}

export async function loadCachedRun(targetOrigin: string, liveFingerprint: string): Promise<CachedRunBundle | null> {
  const domainKey = toDomainKey(targetOrigin);
  const localFile = path.join(CACHE_DIR, `${domainKey}.json`);

  let bundle: CachedRunBundle | null = null;
  try {
    const raw = await fs.readFile(localFile, "utf-8");
    bundle = JSON.parse(raw);
  } catch {
    // Try GCS cache if local disk does not have it (e.g., fresh Cloud Run container)
    const bucket = await getGcsBucket();
    if (bucket) {
      try {
        const file = bucket.file(`cache/${domainKey}.json`);
        const [exists] = await file.exists();
        if (exists) {
          const [buf] = await file.download();
          bundle = JSON.parse(buf.toString("utf-8"));
          await fs.mkdir(CACHE_DIR, { recursive: true });
          await fs.writeFile(localFile, buf, "utf-8");
        }
      } catch {}
    }
  }

  if (!bundle) return null;
  if (bundle.fingerprint !== liveFingerprint) return null;
  if (!Array.isArray(bundle.events) || bundle.events.length === 0) return null;
  return bundle;
}

export async function saveCachedRun(opts: {
  runDir: string;
  targetOrigin: string;
  fingerprint: string;
  baselineScore: number;
  afterScore: number;
  previewUrl: string;
}): Promise<void> {
  const domainKey = toDomainKey(opts.targetOrigin);
  const eventsPath = path.join(opts.runDir, "events.jsonl");

  const events: RunEvent[] = [];
  try {
    const rawEvents = await fs.readFile(eventsPath, "utf-8");
    for (const line of rawEvents.split("\n")) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.type !== "run.completed" && parsed.type !== "run.error") {
          events.push(parsed);
        }
      } catch {}
    }
  } catch {
    return;
  }

  const artifactNames = [
    "crawl.json",
    "understand.json",
    "scoreboard.json",
    "questions.json",
    "frozen-tests.json",
    "baseline.json",
    "after.json",
    "patch.diff",
    "patch-summary.json",
  ];
  const artifacts: Record<string, string> = {};
  for (const name of artifactNames) {
    try {
      artifacts[name] = await fs.readFile(path.join(opts.runDir, name), "utf-8");
    } catch {}
  }

  const previewFiles = await collectDirFiles(path.join(opts.runDir, "preview-site"));

  const bundle: CachedRunBundle = {
    domainKey,
    targetOrigin: opts.targetOrigin,
    fingerprint: opts.fingerprint,
    cachedAt: new Date().toISOString(),
    baselineScore: opts.baselineScore,
    afterScore: opts.afterScore,
    previewUrl: opts.previewUrl,
    events,
    artifacts,
    previewFiles,
  };

  const payload = JSON.stringify(bundle);
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(path.join(CACHE_DIR, `${domainKey}.json`), payload, "utf-8");

  const bucket = await getGcsBucket();
  if (bucket) {
    try {
      await bucket.file(`cache/${domainKey}.json`).save(payload, {
        contentType: "application/json",
      });
    } catch {}
  }
}

export async function hydrateRunFromCache(runDir: string, bundle: CachedRunBundle): Promise<void> {
  await fs.mkdir(runDir, { recursive: true });
  for (const [name, content] of Object.entries(bundle.artifacts)) {
    await fs.writeFile(path.join(runDir, name), content, "utf-8");
  }
  const previewDir = path.join(runDir, "preview-site");
  const siteAfterDir = path.join(runDir, "site-after");
  for (const [relPath, content] of Object.entries(bundle.previewFiles)) {
    for (const targetRoot of [previewDir, siteAfterDir]) {
      const dest = path.join(targetRoot, relPath);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, content, "utf-8");
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function delayForEvent(event: RunEvent): number {
  switch (event.type) {
    case "stage.update":
      return event.status === "running" ? 850 : 350;
    case "understand.ready":
      return 1100;
    case "scoreboard.row":
      return 240;
    case "tests.frozen":
      return 900;
    case "baseline.row":
      return 280;
    case "patch.ready":
      return 1000;
    case "preview.ready":
      return 650;
    case "after.row":
      return 280;
    default:
      return 200;
  }
}

export async function replayCachedEvents(
  bundle: CachedRunBundle,
  bus: RunEventBus,
  onEvent?: (stage: string, data: any) => void
): Promise<void> {
  for (const ev of bundle.events) {
    // Skip the original init event since POST /api/runs already emitted one
    if (ev.type === "stage.update" && ev.stage === "init") continue;
    await sleep(delayForEvent(ev));
    const stamped =
      ev.type === "stage.update"
        ? { ...ev, timestamp: new Date().toISOString() }
        : ev;
    bus.emitEvent(stamped);
    if (onEvent && stamped.type === "stage.update") {
      onEvent(stamped.stage, stamped);
    }
  }
}
