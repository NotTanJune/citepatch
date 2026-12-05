import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";
import fs from "node:fs";
import path from "node:path";
import { triggersRouter } from "./triggers.js";

const app = new Hono();
app.route("/api/runs", triggersRouter);

describe("Triggers Router", () => {
  const runId = "test_run_trig_" + Date.now();
  const runDir = path.join("runs", runId);

  beforeEach(() => {
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify({ runId }), "utf8");
  });

  afterEach(() => {
    try {
      fs.rmSync(runDir, { recursive: true, force: true });
    } catch {}
  });

  it("returns scheduled false when no schedule exists", async () => {
    const res = await app.request(`/api/runs/${runId}/schedule`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.scheduled).toBe(false);
  });

  it("creates a schedule successfully", async () => {
    const res = await app.request(`/api/runs/${runId}/schedule`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": "fake-key",
      },
      body: JSON.stringify({ schedule: "0 10 * * 1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.schedule.schedule).toBe("0 10 * * 1");
    expect(fs.existsSync(path.join(runDir, "schedule.json"))).toBe(true);
  });
});
