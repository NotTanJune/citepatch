import fs from "node:fs";
import path from "node:path";
import { runPlaybook, loadPlaybook, interpolatePlaybook } from "../runner/playbook-runner.js";
import { createGeminiClient, runSearchGroundedQuery, runStructuredQuery } from "../lib/gemini.js";
import { RunEventBus, ScoreboardRow, RunEvent } from "./events.js";

export interface ScoreboardOptions {
  runId: string;
  runsDir?: string;
  targetDomain: string;
  concurrency?: number;
  apiKey?: string;
}

export function normalizeDomain(urlOrDomain: string): string {
  try {
    let clean = urlOrDomain.trim();
    if (!clean.includes("://")) {
      clean = "https://" + clean;
    }
    const parsed = new URL(clean);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return urlOrDomain.toLowerCase().replace(/^www\./, "").replace(/^https?:\/\//, "").split("/")[0];
  }
}

export function isDomainMatch(citationDomain: string, targetDomain: string): boolean {
  const d1 = normalizeDomain(citationDomain);
  const d2 = normalizeDomain(targetDomain);
  if (!d1 || !d2) return false;
  return d1 === d2 || d1.endsWith("." + d2);
}

export async function runScoreboardPipeline(options: ScoreboardOptions, eventBus?: RunEventBus): Promise<ScoreboardRow[]> {
  const { runId, runsDir = "runs", targetDomain, concurrency = 4, apiKey } = options;
  const runDir = path.join(runsDir, runId);
  const bus = eventBus || new RunEventBus(runId, runsDir);

  bus.emitEvent({
    type: "stage.update",
    stage: "scoreboard",
    status: "running",
    message: "Generating buyer discovery questions...",
    timestamp: new Date().toISOString(),
  });

  let understandJson: any = {};
  const understandPath = path.join(runDir, "understand.json");
  if (fs.existsSync(understandPath)) {
    try {
      understandJson = JSON.parse(fs.readFileSync(understandPath, "utf8"));
    } catch {}
  }

  let questions: Array<string | { question: string }> = [];

  try {
    const playbookRes = await runPlaybook<any>("buyer-questions", {
      understand_json: JSON.stringify(understandJson, null, 2),
    }, { runDir, apiKey });
    
    let parsed: any = playbookRes;
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.questions)) {
      questions = parsed.questions;
    } else if (Array.isArray(parsed)) {
      questions = parsed;
    } else if (typeof playbookRes === "string") {
      try {
        const json = JSON.parse(playbookRes);
        if (Array.isArray(json)) questions = json;
        else if (json.questions) questions = json.questions;
      } catch {
        questions = playbookRes.split("\n").map((l: string) => l.replace(/^[0-9]+\.\s*/, "").trim()).filter((l: string) => l.length > 5).slice(0, 20);
      }
    }
  } catch (err: any) {
    bus.emitEvent({
      type: "stage.update",
      stage: "scoreboard",
      status: "error",
      message: `Failed to generate buyer questions: ${err.message}`,
      timestamp: new Date().toISOString(),
    });
    throw err;
  }

  if (questions.length === 0) {
    questions = [
      "best AI workflow tool for teams",
      "how to automate tasks with AI agents",
      "top software for developer productivity",
      "AI assistant for codebase navigation",
    ];
  }

  const total = questions.length;
  let completed = 0;
  let citedCount = 0;
  const rows: ScoreboardRow[] = [];

  let currentIndex = 0;
  const client = createGeminiClient({ apiKey });
  const scoreboardPlaybook = loadPlaybook("playbooks/scoreboard.md");

  async function worker() {
    while (true) {
      const idx = currentIndex++;
      if (idx >= questions.length) break;
      const rawQ = questions[idx];
      const question = typeof rawQ === "string" ? rawQ : rawQ.question;

      try {
        const interpolatedPrompt = interpolatePlaybook(scoreboardPlaybook.instructions, { question });
        const useGrounding = process.env.ENABLE_SEARCH_GROUNDING === "true";

        let answerText = "";
        let citations: Array<{ title: string; url: string; domain: string }> = [];

        if (useGrounding) {
          try {
            const searchResult = await runSearchGroundedQuery(client, interpolatedPrompt, {
              model: scoreboardPlaybook.frontmatter.model,
            });
            answerText = searchResult.outputText;
            citations = (searchResult.citations || []).map((c: any) => ({
              title: c.title,
              url: c.url,
              domain: normalizeDomain(c.url),
            }));
          } catch (searchErr: any) {
            const status = searchErr?.status || searchErr?.statusCode;
            if (status !== 403 && status !== 429) {
              throw searchErr;
            }
          }
        }

        if (!answerText) {
          const structured = await runStructuredQuery<{
            answer: string;
            recommendations: Array<{ title: string; domain: string; url: string }>;
          }>(client, {
            input: interpolatedPrompt,
            model: scoreboardPlaybook.frontmatter.model,
            thinkingLevel: scoreboardPlaybook.frontmatter.thinking_level ?? "low",
            schema: {
              type: "object",
              properties: {
                answer: { type: "string", description: "Concise 90-140 word buyer recommendation answer" },
                recommendations: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      domain: { type: "string" },
                      url: { type: "string" },
                    },
                    required: ["title", "domain", "url"],
                  },
                },
              },
              required: ["answer", "recommendations"],
            },
          });

          answerText = structured.data.answer || "";
          citations = (structured.data.recommendations || []).map((r) => ({
            title: r.title || normalizeDomain(r.domain || r.url),
            url: r.url?.startsWith("http") ? r.url : `https://${normalizeDomain(r.domain || r.url)}`,
            domain: normalizeDomain(r.domain || r.url),
          }));
        }

        let targetCited = false;
        const uniqueDomains: string[] = [];
        for (const c of citations) {
          if (!uniqueDomains.includes(c.domain)) {
            uniqueDomains.push(c.domain);
          }
          if (isDomainMatch(c.domain, targetDomain)) {
            targetCited = true;
          }
        }

        let targetRank: number | null = null;
        if (targetCited) {
          const matchIndex = uniqueDomains.findIndex(d => isDomainMatch(d, targetDomain));
          if (matchIndex !== -1) {
            targetRank = matchIndex + 1;
          }
        }

        const lowerAnswer = answerText.toLowerCase();
        const normTarget = normalizeDomain(targetDomain);
        const mentionedWithoutLink = !targetCited && (lowerAnswer.includes(normTarget) || lowerAnswer.includes(understandJson.productName?.toLowerCase() || ""));

        const row: ScoreboardRow = {
          question,
          answer: answerText,
          citations,
          targetCited,
          targetRank,
          mentionedWithoutLink,
        };

        rows[idx] = row;
        completed++;
        if (targetCited) {
          citedCount++;
        }

        bus.emitEvent({
          type: "scoreboard.row",
          row,
          completed,
          total,
          citedCount,
        });
      } catch (err: any) {
        completed++;
        const row: ScoreboardRow = {
          question,
          answer: `Error executing scoreboard query: ${err.message}`,
          citations: [],
          targetCited: false,
          targetRank: null,
          mentionedWithoutLink: false,
        };
        rows[idx] = row;
        bus.emitEvent({
          type: "scoreboard.row",
          row,
          completed,
          total,
          citedCount,
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, questions.length) }, () => worker());
  await Promise.all(workers);

  const domainCounts: Record<string, number> = {};
  for (const r of rows) {
    if (!r || !r.citations) continue;
    const seenInRow = new Set<string>();
    for (const c of r.citations) {
      if (!isDomainMatch(c.domain, targetDomain) && !seenInRow.has(c.domain)) {
        seenInRow.add(c.domain);
        domainCounts[c.domain] = (domainCounts[c.domain] || 0) + 1;
      }
    }
  }

  const competitorTallies = Object.entries(domainCounts)
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count);

  const scoreboardOutput = {
    targetDomain: normalizeDomain(targetDomain),
    totalQuestions: total,
    citedCount,
    citationRate: total > 0 ? citedCount / total : 0,
    competitorTallies,
    rows,
  };

  if (!fs.existsSync(runDir)) {
    fs.mkdirSync(runDir, { recursive: true });
  }
  fs.writeFileSync(path.join(runDir, "scoreboard.json"), JSON.stringify(scoreboardOutput, null, 2), "utf8");

  bus.emitEvent({
    type: "stage.update",
    stage: "scoreboard",
    status: "done",
    message: `Scoreboard completed: cited in ${citedCount}/${total} queries`,
    timestamp: new Date().toISOString(),
  });

  return rows;
}
