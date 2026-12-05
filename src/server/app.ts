import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "fs";
import { join } from "path";
import { runsRouter } from "./routes/runs.js";
import { previewRouter } from "./routes/preview.js";
import { exportRouter } from "./routes/export.js";
import { triggersRouter } from "./routes/triggers.js";

export function resolvePublicBaseUrl(req: Request): string {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const host = req.headers.get("host") || "localhost:8080";
  if (!host.includes("localhost") && !host.includes("127.0.0.1")) {
    return `${proto}://${host}`;
  }
  return `http://${host}`;
}

export function createApp() {
  const app = new Hono();

  app.use("*", cors());

  app.get("/api/health", (c) => {
    return c.json({
      ok: true,
      hasServerKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.route("/api/runs", runsRouter);
  app.route("/api/runs", triggersRouter);
  app.route("/preview", previewRouter);
  app.route("/api", exportRouter);

  // Serve app/dist static assets if present
  const distPath = join(process.cwd(), "app", "dist");
  const indexPath = join(distPath, "index.html");

  if (existsSync(indexPath)) {
    app.use("/*", serveStatic({ root: "./app/dist" }));
    app.get("*", serveStatic({ root: "./app/dist", path: "index.html" }));
  }

  return app;
}
