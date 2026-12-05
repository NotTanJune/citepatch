import "dotenv/config";
import { runFullPipeline } from "../src/pipeline/orchestrator.js";

async function main() {
  const url = process.argv[2] || "https://everyround.live";
  const runId = `e2e-${Date.now()}`;
  console.log(`Starting E2E run for ${url} with runId ${runId}...`);

  try {
    const result = await runFullPipeline({
      runId,
      targetOrigin: url,
      onEvent: (event: string, data: any) => {
        console.log(`[EVENT] ${event}`, typeof data === "object" ? JSON.stringify(data).slice(0, 100) : data);
      },
    });
    console.log("E2E completed successfully:", result);
  } catch (err) {
    console.error("E2E failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

main();
