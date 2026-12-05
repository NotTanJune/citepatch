import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import fs from "node:fs";
import path from "node:path";
import { RunEventBus, RunManifest, RunEvent } from "../../pipeline/events.js";
import { runScoreboardPipeline, normalizeDomain } from "../../pipeline/scoreboard.js";

export const runsRouter = new Hono();

const RUNS_DIR = "runs";

// Ensure runs dir exists
if (!fs.existsSync(RUNS_DIR)) {
  fs.mkdirSync(RUNS_DIR, { recursive: true });
}

// GET /api/runs - list runs sorted newest first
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

        // Check for scoreboard or understand summaries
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

    // Sort newest first by createdAt or runId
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

// POST /api/runs - start a new run
runsRouter.post("/", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const { url, questionCount } = body;

    if (!url || typeof url !== "string") {
      return c.json({ error: "Missing or invalid 'url' parameter" }, 400);
    }

    let parsedUrl: URL;
    try {
      let cleanUrl = url.trim();
      if (!cleanUrl.includes("://")) cleanUrl = "https://" + cleanUrl;
      parsedUrl = new URL(cleanUrl);
    } catch {
      return c.json({ error: "Invalid URL format" }, 400);
    }

    // SSRF / local check warning if needed, but allow valid http/https
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return c.json({ error: "Only http and https protocols are supported" }, 400);
    }

    const domainSlug = parsedUrl.hostname.replace(/[^a-zA-Z0-9.-]/g, "-");
    const now = new Date();
    const timestamp = now.toISOString().replace(/[-:T]/g, "").slice(0, 14); // YYYYMMDD-HHmmss format approx or custom
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, "");
    const randomHex = Math.random().toString(16).slice(2, 6);
    const runId = `${dateStr}-${timeStr}-${domainSlug}-${randomHex}`;

    const runDir = path.join(RUNS_DIR, runId);
    fs.mkdirSync(runDir, { recursive: true });

    // BYO key overrides server env key in memory for this run ONLY; NEVER written to meta.json or events.jsonl!
    const byoKey = c.req.header("x-gemini-api-key") || undefined;

    const manifest: RunManifest = {
      runId,
      url: parsedUrl.toString(),
      status: "running",
      createdAt: now.toISOString(),
    };

    fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(manifest, null, 2), "utf8");

    const eventBus = new RunEventBus(runId, RUNS_DIR);

    eventBus.emitEvent({
      type: "stage.update",
      stage: "init",
      status: "done",
      message: `Initialized run for ${parsedUrl.toString()}`,
      timestamp: now.toISOString(),
    });

    // Fire async pipeline execution
    (async () => {
      try {
        // Run scoreboard pipeline (which runs buyer-questions and scoreboard)
        await runScoreboardPipeline({
          runId,
          runsDir: RUNS_DIR,
          targetDomain: parsedUrl.hostname,
          concurrency: 4,
          apiKey: byoKey,
        }, eventBus);

        manifest.status = "completed";
        fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(manifest, null, 2), "utf8");

        eventBus.emitEvent({
          type: "run.completed",
          meta: manifest,
        });
      } catch (err: any) {
        manifest.status = "error";
        fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(manifest, null, 2), "utf8");

        eventBus.emitEvent({
          type: "run.error",
          error: err.message,
          stage: "pipeline",
        });
      }
    })();

    return c.json({ runId, status: "running" }, 202);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// GET /api/runs/:id - returns aggregated run snapshot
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

// GET /api/runs/:id/events - SSE endpoint
runsRouter.get("/:id/events", async (c) => {
  const runId = c.req.param("id");
  const runDir = path.join(RUNS_DIR, runId);

  if (!fs.existsSync(runDir)) {
    return c.text("Run not found", 404);
  }

  const eventBus = new RunEventBus(runId, RUNS_DIR);
  const eventsFilePath = eventBus.getEventsFilePath();

  return streamSSE(c, async (stream) => {
    // 1. Replay existing events.jsonl lines in order
    if (fs.existsSync(eventsFilePath)) {
      try {
        const lines = fs.readFileSync(eventsFilePath, "utf8").split("\n");
        for (const line of lines) {
          if (line.trim()) {
            await stream.write(`data: ${line}\n\n`);
          }
        }
      } catch {}
    }

    // Check if run is already completed or error in meta.json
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
      return;
    }

    // 2. Stream live events & heartbeat
    const onEvent = async (event: RunEvent) => {
      try {
        await stream.write(`data: ${JSON.stringify(event)}\n\n`);
        if (event.type === "run.completed" || event.type === "run.error") {
          try { stream.close(); } catch {}
        }
      } catch {}
    };

    eventBus.on("event", onEvent);

    const heartbeatInterval = setInterval(async () => {
      try {
        await stream.write(`: heartbeat\n\n`);
      } catch {
        clearInterval(heartbeatInterval);
      }
    }, 15000);

    // Keep stream open until closed or completed
    await new Promise<void>((resolve) => {
      const checkInterval = setInterval(() => {
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
            if (meta.status === "completed" || meta.status === "error") {
              clearInterval(checkInterval);
              clearInterval(heartbeatInterval);
              eventBus.off("event", onEvent);
              resolve();
            }
          } catch {}
        }
      }, 1000);

      stream.onAbort(() => {
        clearInterval(checkInterval);
        clearInterval(heartbeatInterval);
        eventBus.off("event", onEvent);
        resolve();
      });
    });
  });
});
