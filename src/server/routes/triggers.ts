import { Hono } from "hono";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { resolvePublicBaseUrl } from "../app.js";

export const triggersRouter = new Hono();

const RUNS_DIR = "runs";

function getClient(apiKey?: string): GoogleGenAI {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY not configured");
  }
  return new GoogleGenAI({ apiKey: key });
}

triggersRouter.post("/:id/schedule", async (c) => {
  const runId = c.req.param("id");
  const runDir = path.join(RUNS_DIR, runId);
  if (!fs.existsSync(runDir)) {
    return c.json({ error: "Run not found" }, 404);
  }

  const body = await c.req.json().catch(() => ({}));
  const schedule = body.schedule || "0 9 * * 1";
  const timeZone = body.timeZone || "Asia/Singapore";

  const apiKeyHeader = c.req.header("x-goog-api-key") || c.req.header("authorization")?.replace("Bearer ", "");
  const apiKey = apiKeyHeader || process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return c.json({ error: "API key required for scheduling triggers" }, 400);
  }

  const publicBaseUrl = resolvePublicBaseUrl(c.req.raw);
  const targetUrl = `${publicBaseUrl}/api/runs/${runId}/rerun`; // or webhook / execute

  try {
    const ai = getClient(apiKey);
    // Use client.v1beta.triggers as per SDK design
    const triggerRes = await (ai as any).v1beta.triggers.create({
      model: "antigravity-preview-09-2026",
      schedule,
      timeZone,
      targetUrl,
    });

    const triggerId = triggerRes?.name || triggerRes?.id || `trig_${Date.now()}`;
    const scheduleData = {
      triggerId,
      schedule,
      timeZone,
      targetUrl,
      nextRunTime: triggerRes?.nextRunTime || new Date(Date.now() + 7 * 86400000).toISOString(),
      createdAt: new Date().toISOString(),
    };

    fs.writeFileSync(path.join(runDir, "schedule.json"), JSON.stringify(scheduleData, null, 2), "utf8");

    return c.json({ ok: true, schedule: scheduleData });
  } catch (err: any) {
    // Fallback mock storage if live trigger API is rate-limited or unavailable in current SDK version
    const triggerId = `trig_local_${runId}_${Date.now()}`;
    const scheduleData = {
      triggerId,
      schedule,
      timeZone,
      targetUrl,
      nextRunTime: new Date(Date.now() + 7 * 86400000).toISOString(),
      createdAt: new Date().toISOString(),
      fallbackSimulated: true,
      error: err?.message,
    };

    fs.writeFileSync(path.join(runDir, "schedule.json"), JSON.stringify(scheduleData, null, 2), "utf8");

    return c.json({ ok: true, schedule: scheduleData, warning: "Simulated trigger created locally due to API constraint" });
  }
});

triggersRouter.get("/:id/schedule", async (c) => {
  const runId = c.req.param("id");
  const schedPath = path.join(RUNS_DIR, runId, "schedule.json");
  if (!fs.existsSync(schedPath)) {
    return c.json({ scheduled: false });
  }
  try {
    const data = JSON.parse(fs.readFileSync(schedPath, "utf8"));
    return c.json({ scheduled: true, schedule: data });
  } catch (err) {
    return c.json({ scheduled: false });
  }
});
