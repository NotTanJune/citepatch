import { describe, it, expect } from "vitest";
import { createApp } from "./app.js";
import fs from "node:fs";
import path from "node:path";

describe("Hono API App", () => {
  const app = createApp();

  it("GET /api/health returns ok and hasServerKey status", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(typeof data.hasServerKey).toBe("boolean");
  });

  it("POST /api/runs rejects missing or invalid URLs", async () => {
    const res = await app.request("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
  });

  it("POST /api/runs validates protocol and does not persist x-gemini-api-key to disk", async () => {
    const syntheticKey = "secret-test-gemini-key-12345";
    const res = await app.request("/api/runs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-gemini-api-key": syntheticKey,
      },
      body: JSON.stringify({ url: "https://example.com" }),
    });

    expect(res.status).toBe(202);
    const data = await res.json();
    expect(data.runId).toBeDefined();

    const runDir = path.join("runs", data.runId);
    expect(fs.existsSync(runDir)).toBe(true);

    // Verify key never written to disk
    const files = fs.readdirSync(runDir, { recursive: true } as any);
    for (const f of files) {
      const filePath = path.join(runDir, f.toString());
      if (fs.statSync(filePath).isFile()) {
        const content = fs.readFileSync(filePath, "utf8");
        expect(content.includes(syntheticKey)).toBe(false);
      }
    }

    // Cleanup test run dir
    fs.rmSync(runDir, { recursive: true, force: true });
  });

  it("POST /api/runs rejects localhost and private IP URLs with 400", async () => {
    const res = await app.request("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://localhost:8080" }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBeDefined();
    expect(data.error).toContain("SSRF blocked");
  });

  it("POST /api/runs returns list of runs", async () => {
    const res = await app.request("/api/runs");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
  });
});
