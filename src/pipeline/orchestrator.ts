import fs from "node:fs/promises";
import path from "node:path";
import { crawlSite } from "../crawler/crawl.js";
import { runPlaybook } from "../runner/playbook-runner.js";
import { runScoreboardPipeline } from "../pipeline/scoreboard.js";
import { freezeTestSet, evaluateSite } from "../pipeline/freeze-and-grade.js";
import { runManagedPatchAgent } from "../pipeline/patch-agent.js";
import { prepareAndPublishPreview } from "../preview/publish-preview.js";
import { RunEventBus, RunManifest } from "./events.js";
import {
  computeSiteFingerprint,
  loadCachedRun,
  saveCachedRun,
  hydrateRunFromCache,
  replayCachedEvents,
} from "./run-cache.js";

export interface PipelineOptions {
  runId: string;
  targetOrigin: string;
  apiKey?: string;
  eventBus?: RunEventBus;
  publicBaseUrl?: string;
  onEvent?: (event: string, data: any) => void;
}

export async function runFullPipeline(options: PipelineOptions) {
  const { runId, targetOrigin, apiKey, eventBus, publicBaseUrl, onEvent } = options;
  const runDir = path.resolve(process.cwd(), "runs", runId);
  await fs.mkdir(runDir, { recursive: true });

  const bus = eventBus || new RunEventBus(runId, "runs");

  const emit = (stage: string, message: string, status: "running" | "done" | "error" = "running") => {
    const ev = {
      type: "stage.update" as const,
      stage,
      status,
      message,
      timestamp: new Date().toISOString(),
    };
    bus.emitEvent(ev);
    if (onEvent) onEvent(stage, ev);
  };

  const metaPath = path.join(runDir, "meta.json");
  const updateMeta = async (patch: Record<string, any>) => {
    let current: any = { runId, url: targetOrigin, status: "running", createdAt: new Date().toISOString() };
    try {
      current = JSON.parse(await fs.readFile(metaPath, "utf-8"));
    } catch {}
    const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
    await fs.writeFile(metaPath, JSON.stringify(updated, null, 2), "utf-8");
    return updated;
  };

  await updateMeta({ status: "running", runId, targetOrigin });

  try {
    // Fast change-detection check: if site HTML is unchanged since last scan, replay cached audit with realistic pacing
    const liveFingerprint = await computeSiteFingerprint(targetOrigin);
    if (liveFingerprint) {
      const cached = await loadCachedRun(targetOrigin, liveFingerprint);
      if (cached) {
        await hydrateRunFromCache(runDir, cached);
        await replayCachedEvents(cached, bus, onEvent);
        const finalMeta: RunManifest = await updateMeta({
          status: "completed",
          baselineScore: cached.baselineScore,
          afterScore: cached.afterScore,
          previewUrl: cached.previewUrl,
          cached: true,
        });
        bus.emitEvent({
          type: "run.completed",
          meta: finalMeta,
        });
        return {
          runId,
          baselineScore: cached.baselineScore,
          afterScore: cached.afterScore,
          previewUrl: cached.previewUrl,
        };
      }
    }

    emit("crawl", "Crawling target site...", "running");
    const siteBeforeDir = path.join(runDir, "site-before");
    await fs.mkdir(siteBeforeDir, { recursive: true });
    const crawlResult = await crawlSite(targetOrigin, runDir);
    await fs.writeFile(path.join(runDir, "crawl.json"), JSON.stringify(crawlResult, null, 2), "utf-8");
    emit("crawl", "Crawl completed successfully.", "done");

    emit("understand", "Running understand analysis...", "running");
    const understandResult: any = await runPlaybook(
      "understand",
      { input_json: JSON.stringify(crawlResult, null, 2) },
      { runDir, apiKey }
    );
    await fs.writeFile(path.join(runDir, "understand.json"), JSON.stringify(understandResult, null, 2), "utf-8");
    bus.emitEvent({
      type: "understand.ready",
      data: understandResult,
    });
    emit("understand", "Understand analysis completed.", "done");

    emit("scoreboard", "Running scoreboard pipeline...", "running");
    const scoreboardRows = await runScoreboardPipeline({
      runId,
      runsDir: "runs",
      targetDomain: crawlResult.domain,
      apiKey,
    }, bus);
    const scoreboardJson = { rows: scoreboardRows };
    await fs.writeFile(path.join(runDir, "questions.json"), JSON.stringify(scoreboardJson, null, 2), "utf-8");
    await fs.writeFile(path.join(runDir, "scoreboard.json"), JSON.stringify(scoreboardJson, null, 2), "utf-8");
    emit("scoreboard", "Scoreboard evaluation completed.", "done");

    emit("freeze", "Freezing evaluation test set...", "running");
    const frozenTests = await freezeTestSet({
      runDir,
      understandJson: understandResult,
      crawlSummaryJson: crawlResult,
      scoreboardJson,
      apiKey,
    });
    bus.emitEvent({
      type: "tests.frozen",
      data: frozenTests,
    });
    emit("freeze", "Test set frozen successfully.", "done");

    emit("baseline", "Evaluating baseline site score...", "running");
    const baselineEval = await evaluateSite({
      baseUrl: targetOrigin,
      frozenTests,
      runDir,
      artifactName: "baseline.json",
      eventType: "baseline.row",
      apiKey,
      emitEvent: (ev) => bus.emitEvent(ev as any),
    });
    await updateMeta({ baselineScore: baselineEval.score });
    emit("baseline", `Baseline score: ${baselineEval.score}/${baselineEval.total}`, "done");

    emit("patch", "Running managed patch agent...", "running");
    const patchResult = await runManagedPatchAgent({
      runId,
      runDir,
      understandJson: understandResult,
      gapsJson: { domain: crawlResult.domain },
      frozenTests,
      apiKey,
    });
    bus.emitEvent({
      type: "patch.ready",
      data: patchResult.patchSummary || {},
      diff: patchResult.patchDiff || "",
    });
    emit("patch", "Patch generated successfully.", "done");

    emit("preview", "Preparing and publishing preview site...", "running");
    const siteAfterDir = path.join(runDir, "site-after");
    const previewSiteDir = path.join(runDir, "preview-site");
    const { publicPreviewBaseUrl } = await prepareAndPublishPreview({
      runId,
      siteAfterDir,
      previewSiteDir,
      targetOrigin,
      publicBaseUrl,
    });
    await updateMeta({ previewUrl: publicPreviewBaseUrl });
    bus.emitEvent({
      type: "preview.ready",
      previewUrl: publicPreviewBaseUrl,
    });
    emit("preview", `Preview published at ${publicPreviewBaseUrl}`, "done");

    emit("after", "Evaluating after preview score...", "running");
    const afterEval = await evaluateSite({
      baseUrl: publicPreviewBaseUrl,
      frozenTests,
      runDir,
      artifactName: "after.json",
      eventType: "after.row",
      apiKey,
      emitEvent: (ev) => bus.emitEvent(ev as any),
    });
    await updateMeta({ afterScore: afterEval.score });
    emit("after", `After score: ${afterEval.score}/${afterEval.total}`, "done");

    const finalMeta: RunManifest = await updateMeta({
      status: "completed",
      baselineScore: baselineEval.score,
      afterScore: afterEval.score,
    });

    if (liveFingerprint) {
      await saveCachedRun({
        runDir,
        targetOrigin,
        fingerprint: liveFingerprint,
        baselineScore: baselineEval.score,
        afterScore: afterEval.score,
        previewUrl: publicPreviewBaseUrl,
      }).catch(() => {});
    }

    bus.emitEvent({
      type: "run.completed",
      meta: finalMeta,
    });

    return {
      runId,
      baselineScore: baselineEval.score,
      afterScore: afterEval.score,
      previewUrl: publicPreviewBaseUrl,
    };
  } catch (err: any) {
    await updateMeta({ status: "error", error: err.message });
    bus.emitEvent({
      type: "run.error",
      error: err.message,
      stage: "pipeline",
    });
    throw err;
  }
}
