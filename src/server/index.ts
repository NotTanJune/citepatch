import "dotenv/config";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import fs from "node:fs";
import path from "node:path";

const app = createApp();
const port = Number(process.env.PORT) || 8080;

// Serve static app/dist if it exists
const distPath = path.resolve("app/dist");
if (fs.existsSync(distPath)) {
  console.log(`Serving static frontend from ${distPath}`);
  // Simple static file serving or middleware can be added here if needed
}

console.log(`Server starting on port ${port}...`);
serve({
  fetch: app.fetch,
  port,
});
