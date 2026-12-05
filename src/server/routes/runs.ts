import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import fs from "node:fs";
import path from "node:path";
import { normalizeAndValidateUrl } from "../../crawler/crawl.js";
import { RunEventBus, RunManifest, RunEvent } from "../../pipeline/events.js";
import { runFullPipeline } from "../../pipeline/orchestrator.js";

export const runsRouter = new Hono();

const RUNS_DIR = "runs";
const activeEventBuses = new Map<string, RunEventBus>();

function getOrCreateEventBus(runId: string): RunEventBus {
  const existing = activeEventBuses.get(runId);
  if (existing) return existing;
  const bus = new RunEventBus(runId, RUNS_DIR);
  activeEventBuses.set(runId, bus);
  return bus;
}

if (!fs.existsSync(RUNS_DIR)) {
  fs.mkdirSync(RUNS_DIR, { recursive: true });
}

runsRouter.get("/", (c) => {
  try {
    if (!fs.existsSync(RUNS_DIR)) {
      return c.json([]);
    }
    const entries = fs.readdirSync(RUNS_DIR, { withFileTypes: true });
    const runs: any[] = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const runId = entry.name;
        const metaPath = path.join(RUNS_DIR, runId, "meta.json");
        let meta: any = { runId, status: "unknown", createdAt: new Date().toISOString() };
        if (fs.existsSync(metaPath)) {
          try {
            meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
          } catch {}
        }

        const sbPath = path.join(RUNS_DIR, runId, "scoreboard.json");
        let scoreboardSummary: any = null;
        if (fs.existsSync(sbPath)) {
          try {
            const sb = JSON.parse(fs.readFileSync(sbPath, "utf8"));
            scoreboardSummary = {
              citedCount: sb.citedCount,
              totalQuestions: sb.totalQuestions,
              citationRate: sb.citationRate,
            };
          } catch {}
        }

        runs.push({
          ...meta,
          isDemo: runId.startsWith("demo-"),
          scoreboard: scoreboardSummary,
        });
      }
    }

    runs.sort((a, b) => {
      const tA = new Date(a.createdAt || 0).getTime();
      const tB = new Date(b.createdAt || 0).getTime();
      return tB - tA;
    });

    return c.json(runs);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

runsRouter.post("/", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const { url } = body;

    if (!url || typeof url !== "string") {
      return c.json({ error: "Missing or invalid 'url' parameter" }, 400);
    }

    let validated: { url: string; origin: string; domain: string };
    try {
      validated = normalizeAndValidateUrl(url);
    } catch (err: any) {
      return c.json({ error: err.message }, 400);
    }

    const parsedUrl = new URL(validated.url);
    const domainSlug = validated.domain.replace(/[^a-zA-Z0-9.-]/g, "-");
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, "");
    const randomHex = Math.random().toString(16).slice(2, 6);
    const runId = `${dateStr}-${timeStr}-${domainSlug}-${randomHex}`;

    const runDir = path.join(RUNS_DIR, runId);
    fs.mkdirSync(runDir, { recursive: true });

    const byoKey = c.req.header("x-gemini-api-key") || undefined;

    const manifest: RunManifest = {
      runId,
      url: parsedUrl.toString(),
      status: "running",
      createdAt: now.toISOString(),
    };

    fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(manifest, null, 2), "utf8");

    const eventBus = getOrCreateEventBus(runId);

    eventBus.emitEvent({
      type: "stage.update",
      stage: "init",
      status: "done",
      message: `Initialized run for ${parsedUrl.toString()}`,
      timestamp: now.toISOString(),
    });

    (async () => {
      try {
        await runFullPipeline({
          runId,
          targetOrigin: parsedUrl.origin,
          apiKey: byoKey,
          eventBus,
        });
      } catch (err: any) {
        try {
          if (fs.existsSync(runDir)) {
            manifest.status = "error";
            fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(manifest, null, 2), "utf8");
          }
        } catch {}

        eventBus.emitEvent({
          type: "run.error",
          error: err.message,
          stage: "pipeline",
        });
      } finally {
        // Keep bus briefly for late subscribers, then clean up
        setTimeout(() => {
          activeEventBuses.delete(runId);
        }, 60_000).unref?.();
      }
    })();

    return c.json({ runId, status: "running" }, 202);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

runsRouter.get("/:id", (c) => {
  const runId = c.req.param("id");
  const runDir = path.join(RUNS_DIR, runId);

  if (!fs.existsSync(runDir)) {
    return c.json({ error: "Run not found" }, 404);
  }

  const readJson = (fileName: string) => {
    const filePath = path.join(runDir, fileName);
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, "utf8"));
      } catch {}
    }
    return null;
  };

  const snapshot = {
    meta: readJson("meta.json"),
    crawl: readJson("crawl.json"),
    understand: readJson("understand.json"),
    scoreboard: readJson("scoreboard.json"),
    frozenTests: readJson("tests.json"),
    baseline: readJson("baseline.json"),
    patchSummary: readJson("patch-summary.json"),
    diff: fs.existsSync(path.join(runDir, "patch.diff")) ? fs.readFileSync(path.join(runDir, "patch.diff"), "utf8") : null,
    after: readJson("after.json"),
  };

  return c.json(snapshot);
});

runsRouter.get("/:id/events", async (c) => {
  const runId = c.req.param("id");
  const runDir = path.join(RUNS_DIR, runId);

  if (!fs.existsSync(runDir)) {
    return c.text("Run not found", 404);
  }

  const eventBus = getOrCreateEventBus(runId);
  const eventsFilePath = eventBus.getEventsFilePath();

  return streamSSE(c, async (stream) => {
    // Buffer any live events that arrive while replaying events.jsonl
    const pendingLive: string[] = [];
    let replaying = true;
    const seen = new Set<string>();
    let resolveStream: (() => void) | null = null;

    const writeEventLine = async (line: string, eventType?: string) => {
      if (seen.has(line)) return;
      seen.add(line);
      await stream.write(`data: ${line}\n\n`);
      if (eventType === "run.completed" || eventType === "run.error") {
        resolveStream?.();
        try { stream.close(); } catch {}
      }
    };

    const onEvent = async (event: RunEvent) => {
      const line = JSON.stringify(event);
      if (replaying) {
        pendingLive.push(line);
        return;
      }
      try {
        await writeEventLine(line, event.type);
      } catch {}
    };

    eventBus.on("event", onEvent);

    if (fs.existsSync(eventsFilePath)) {
      try {
        const lines = fs.readFileSync(eventsFilePath, "utf8").split("\n");
        for (const line of lines) {
          if (line.trim()) {
            seen.add(line);
            await stream.write(`data: ${line}\n\n`);
          }
        }
      } catch {}
    }

    replaying = false;
    for (const line of pendingLive) {
      try {
        const parsed = JSON.parse(line);
        await writeEventLine(line, parsed.type);
      } catch {}
    }

    let isFinished = false;
    const metaPath = path.join(runDir, "meta.json");
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        if (meta.status === "completed" || meta.status === "error" || meta.status === "failed") {
          isFinished = true;
        }
      } catch {}
    }

    if (isFinished) {
      eventBus.off("event", onEvent);
      return;
    }

    const heartbeatInterval = setInterval(async () => {
      try {
        await stream.write(`: heartbeat\n\n`);
      } catch {
        clearInterval(heartbeatInterval);
      }
    }, 15000);

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearInterval(checkInterval);
        clearInterval(heartbeatInterval);
        eventBus.off("event", onEvent);
        resolve();
      };
      resolveStream = done;

      const checkInterval = setInterval(() => {
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            if (meta.status === "completed" || meta.status === "error" || meta.status === "failed") {
              done();
            }
          } catch {}
        }
      }, 1000);

      stream.onAbort(done);
    });
  });
});
