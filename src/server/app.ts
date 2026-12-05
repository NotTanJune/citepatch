import { Hono } from "hono";
import { cors } from "hono/cors";
import { runsRouter } from "./routes/runs.js";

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

  return app;
}
