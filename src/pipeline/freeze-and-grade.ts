import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runPlaybook } from '../runner/playbook-runner.js';
import { createGeminiClient, runUrlContextQuery } from '../lib/gemini.js';

export interface FrozenTestItem {
  id: string;
  question: string;
  expectedAnswer: string;
}

export interface FrozenTestSet {
  questions: FrozenTestItem[];
  lockedAt: string;
  sha256: string;
}

export interface EvaluationRow {
  questionId: string;
  question: string;
  expectedAnswer: string;
  geminiAnswer: string;
  citations: any[];
  correct: boolean;
  reason: string;
}

export interface EvaluationReport {
  rows: EvaluationRow[];
  score: number;
  total: number;
  evaluatedAt: string;
}

export function computeFrozenTestHash(questions: FrozenTestItem[], lockedAt: string): string {
  const payload = JSON.stringify({ questions, lockedAt });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export class TamperedTestSetError extends Error {
  constructor(message = 'Frozen test set hash mismatch! Test set was tampered with.') {
    super(message);
    this.name = 'TamperedTestSetError';
  }
}

export async function freezeTestSet(opts: {
  runDir: string;
  understandJson: any;
  crawlSummaryJson: any;
  scoreboardJson: any;
  apiKey?: string;
}): Promise<FrozenTestSet> {
  const result: any = await runPlaybook(
    'freeze-tests',
    {
      understand_json: JSON.stringify(opts.understandJson, null, 2),
      crawl_summary_json: JSON.stringify(opts.crawlSummaryJson, null, 2),
      scoreboard_json: JSON.stringify(opts.scoreboardJson, null, 2),
    },
    { runDir: opts.runDir, apiKey: opts.apiKey }
  );

  const questions = (result.questions || []).slice(0, 10);
  const lockedAt = new Date().toISOString();
  const sha256 = computeFrozenTestHash(questions, lockedAt);

  const frozenSet: FrozenTestSet = {
    questions,
    lockedAt,
    sha256,
  };

  fs.mkdirSync(opts.runDir, { recursive: true });
  fs.writeFileSync(path.join(opts.runDir, 'frozen-tests.json'), JSON.stringify(frozenSet, null, 2), 'utf-8');

  return frozenSet;
}

export async function discoverEvaluationUrls(baseUrl: string): Promise<string[]> {
  const cleanedBase = baseUrl.replace(/\/$/, '');
  const urls: string[] = [];
  const visited = new Set<string>();

  const addUrl = (u: string) => {
    if (!visited.has(u) && urls.length < 20) {
      visited.add(u);
      urls.push(u);
    }
  };

  // 1. Root / Homepage (GCS buckets serve /index.html rather than /)
  let homeHtml = '';
  try {
    const rootRes = await fetch(`${cleanedBase}/`, { method: 'GET' });
    if (rootRes.ok) {
      addUrl(`${cleanedBase}/`);
      homeHtml = await rootRes.text();
    } else {
      const idxRes = await fetch(`${cleanedBase}/index.html`, { method: 'GET' });
      if (idxRes.ok) {
        addUrl(`${cleanedBase}/index.html`);
        homeHtml = await idxRes.text();
      } else {
        addUrl(`${cleanedBase}/`);
      }
    }
  } catch {
    addUrl(`${cleanedBase}/`);
  }

  // 2. llms.txt
  const llmsUrl = `${cleanedBase}/llms.txt`;
  try {
    const res = await fetch(llmsUrl, { method: 'GET' });
    if (res.ok) {
      addUrl(llmsUrl);
    }
  } catch {}

  // 3. sitemap.xml (map pathnames onto cleanedBase so GCS/preview origins discover all new guide pages)
  const sitemapUrl = `${cleanedBase}/sitemap.xml`;
  try {
    const res = await fetch(sitemapUrl, { method: 'GET' });
    if (res.ok) {
      const xmlText = await res.text();
      const locRegex = /<loc>(.*?)<\/loc>/g;
      let match;
      while ((match = locRegex.exec(xmlText)) !== null && urls.length < 20) {
        let loc = match[1].trim();
        if (loc.startsWith('/')) {
          loc = `${cleanedBase}${loc}`;
        } else if (!loc.startsWith(cleanedBase)) {
          try {
            const parsedLoc = new URL(loc);
            const mapped = `${cleanedBase}${parsedLoc.pathname === '/' ? '/index.html' : parsedLoc.pathname}`;
            loc = mapped;
          } catch {}
        }
        if (loc.startsWith(cleanedBase)) {
          addUrl(loc);
        }
      }
    }
  } catch {}

  // 4. Homepage internal links crawl
  if (homeHtml) {
    const hrefRegex = /href=["']([^"']+)["']/g;
    let match;
    while ((match = hrefRegex.exec(homeHtml)) !== null && urls.length < 20) {
      const href = match[1].trim();
      if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) {
        continue;
      }
      let fullUrl = href;
      if (href.startsWith('/')) {
        fullUrl = `${cleanedBase}${href}`;
      } else if (!href.startsWith('http')) {
        fullUrl = `${cleanedBase}/${href}`;
      }
      if (fullUrl.startsWith(cleanedBase)) {
        addUrl(fullUrl);
      }
    }
  }

  return urls.slice(0, 20);
}

export async function evaluateSite(opts: {
  baseUrl: string;
  frozenTests: FrozenTestSet;
  runDir: string;
  artifactName: 'baseline.json' | 'after.json';
  eventType: 'baseline.row' | 'after.row';
  apiKey?: string;
  emitEvent?: (event: { type: string; data: any }) => void;
}): Promise<EvaluationReport> {
  // 1. Verify integrity hash
  const expectedHash = computeFrozenTestHash(opts.frozenTests.questions, opts.frozenTests.lockedAt);
  if (expectedHash !== opts.frozenTests.sha256) {
    throw new TamperedTestSetError();
  }

  const client = createGeminiClient({ apiKey: opts.apiKey });
  const urls = await discoverEvaluationUrls(opts.baseUrl);

  const rows: EvaluationRow[] = [];
  let correctCount = 0;

  // Run with concurrency = 5 for faster evaluation
  const questions = opts.frozenTests.questions;
  const concurrency = 5;

  for (let i = 0; i < questions.length; i += concurrency) {
    const batch = questions.slice(i, i + concurrency);
    const batchPromises = batch.map(async (q) => {
      const prompt = `Answer the following buyer question using ONLY information explicitly found at these URLs from the website:\n${urls.join('\n')}\n\nIf the provided pages do not contain enough specific information to answer confidently, state clearly what is missing rather than guessing.\n\nQuestion: ${q.question}`;

      let geminiAnswer = '';
      let citations: any[] = [];
      try {
        const queryRes = await runUrlContextQuery(client, prompt, urls);
        geminiAnswer = queryRes.outputText;
        citations = queryRes.citations;
      } catch (err: any) {
        geminiAnswer = `Error fetching or querying URLs: ${err.message}`;
      }

      // Grade via grade playbook
      let correct = false;
      let reason = '';
      try {
        const gradeRes: any = await runPlaybook(
          'grade',
          {
            question: q.question,
            expectedAnswer: q.expectedAnswer,
            geminiAnswer,
          },
          { runDir: opts.runDir, apiKey: opts.apiKey }
        );

        correct = Boolean(gradeRes.correct);
        reason = String(gradeRes.reason || '');
      } catch (err: any) {
        reason = `Grading failed: ${err.message}`;
      }

      const row: EvaluationRow = {
        questionId: q.id,
        question: q.question,
        expectedAnswer: q.expectedAnswer,
        geminiAnswer,
        citations,
        correct,
        reason,
      };

      if (correct) {
        correctCount++;
      }

      if (opts.emitEvent) {
        opts.emitEvent({
          type: opts.eventType,
          data: row,
        });
      }

      return row;
    });

    const batchResults = await Promise.all(batchPromises);
    rows.push(...batchResults);
  }

  const report: EvaluationReport = {
    rows,
    score: correctCount,
    total: questions.length,
    evaluatedAt: new Date().toISOString(),
  };

  fs.mkdirSync(opts.runDir, { recursive: true });
  fs.writeFileSync(path.join(opts.runDir, opts.artifactName), JSON.stringify(report, null, 2), 'utf-8');

  return report;
}
