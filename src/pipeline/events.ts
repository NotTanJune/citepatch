import fs from "node:fs";
import path from "node:path";
import EventEmitter from "node:events";

export interface SiteUnderstanding {
  productName?: string;
  domain?: string;
  [key: string]: any;
}

export interface FrozenTestSet {
  [key: string]: any;
}

export interface PatchSummary {
  [key: string]: any;
}

export interface RunManifest {
  runId: string;
  url: string;
  status: "running" | "completed" | "error";
  createdAt: string;
  [key: string]: any;
}

export interface ScoreboardRow {
  question: string;
  answer: string;
  citations: Array<{ title?: string; url: string; domain: string }>;
  targetCited: boolean;
  targetRank: number | null;
  mentionedWithoutLink: boolean;
}

export type RunEvent =
  | { type: "stage.update"; stage: string; status: "running" | "done" | "error"; message?: string; timestamp: string }
  | { type: "understand.ready"; data: SiteUnderstanding }
  | { type: "scoreboard.row"; row: ScoreboardRow; completed: number; total: number; citedCount: number }
  | { type: "tests.frozen"; data: FrozenTestSet }
  | { type: "baseline.row"; item: any; score: number; completed: number; total: number }
  | { type: "patch.ready"; data: PatchSummary; diff: string }
  | { type: "preview.ready"; previewUrl: string }
  | { type: "after.row"; item: any; score: number; completed: number; total: number }
  | { type: "run.completed"; meta: RunManifest }
  | { type: "run.error"; error: string; stage: string };

export class RunEventBus extends EventEmitter {
  private runId: string;
  private runsDir: string;
  private eventsFilePath: string;

  constructor(runId: string, runsDir = "runs") {
    super();
    this.runId = runId;
    this.runsDir = runsDir;
    const runDir = path.join(runsDir, runId);
    if (!fs.existsSync(runDir)) {
      fs.mkdirSync(runDir, { recursive: true });
    }
    this.eventsFilePath = path.join(runDir, "events.jsonl");
  }

  public emitEvent(event: RunEvent): void {
    const line = JSON.stringify(event) + "\n";
    try {
      fs.appendFileSync(this.eventsFilePath, line, "utf8");
    } catch (err) {
      console.error(`Failed to append event to ${this.eventsFilePath}:`, err);
    }
    this.emit("event", event);
  }

  public getEventsFilePath(): string {
    return this.eventsFilePath;
  }
}
