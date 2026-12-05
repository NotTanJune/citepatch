# Plan 003: Implement `buyer-questions.md`, Search-grounded streaming `scoreboard.md`, and Hono SSE API

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat de49f31..HEAD -- playbooks/buyer-questions.md playbooks/scoreboard.md src/pipeline/scoreboard.ts src/server/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/002-playbook-runner-and-crawl-understand.md`
- **Category**: direction
- **Planned at**: commit `de49f31`, 2026-12-05

## Why this matters

Step 3 of the user flow is the live-demo hook: within 30–60 seconds of pasting a URL, the user must watch ~20 realistic buyer questions stream onto the scoreboard row by row, revealing which competitors Gemini cites via Google Search Grounding and how rarely their own domain appears. Delivering both the concurrent Search-grounded scoreboard pipeline and the Hono Server-Sent Events (SSE) API lets the UI stream live runs AND replay cached runs identically.

## Current state

- After Plan 002:
  - `src/crawler/crawl.ts` crawls up to 20 pages into `runs/<id>/site-before/` and `crawl.json`.
  - `src/runner/playbook-runner.ts` executes markdown playbooks from `/playbooks/*.md` and logs traces to `runs/<id>/logs/`.
  - `playbooks/understand.md` produces `runs/<id>/understand.json`.
  - `src/lib/gemini.ts` provides `runSearchGroundedQuery` (with `url_citation` extraction and free-tier `gemini-3.5-flash-lite` fallback on 403).
- No scoreboard playbooks, event bus, or Hono server routes exist yet.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `bun run typecheck` | exit 0, 0 errors |
| Unit & API tests | `bun run test` | exit 0, all Vitest suites pass |
| Start dev API server | `bunx tsx src/server/index.ts` | listens on `PORT` (default `8080`), `GET /api/health` returns 200 |

## Scope

**In scope**:
- `playbooks/buyer-questions.md` (create)
- `playbooks/scoreboard.md` (create)
- `src/pipeline/events.ts` (create — typed per-run `EventEmitter` + JSONL event log in `runs/<id>/events.jsonl` for instant SSE replay)
- `src/pipeline/scoreboard.ts` (create — runs `buyer-questions.md` then executes `scoreboard.md` across ~20 questions with bounded concurrency = 4, emitting each row immediately as it finishes)
- `src/pipeline/scoreboard.test.ts` (create)
- `src/server/app.ts` (create — Hono app factory, testable via `app.request(...)` without binding a port)
- `src/server/index.ts` (create — `@hono/node-server` entrypoint + static `app/dist` serving when built)
- `src/server/routes/runs.ts` (create — `POST /api/runs`, `GET /api/runs`, `GET /api/runs/:id`, `GET /api/runs/:id/events` SSE)
- `src/server/app.test.ts` (create)

**Out of scope**:
- Freeze, baseline, patch, preview, and after-score stages (wired into the same orchestrator in Plans 004 and 005 — leave clean stage hooks in `src/pipeline/`).
- Frontend React code in `app/` (Plan 006).

## Git workflow

- Work directly on `main` in the repo working tree.
- Commit per logical step (`feat(playbooks): ...`, `feat(server): ...`). Do NOT push.

## Steps

### Step 1: Author `playbooks/buyer-questions.md` and `playbooks/scoreboard.md`

1. `playbooks/buyer-questions.md` (`runner: interaction`, `model: gemini-4-hydrogen`, `thinking_level: low`, `schema: buyer-questions`, `output_artifact: questions.json`):
   - Takes `{{understand_json}}` (product summary, buyer personas, core capabilities, missing topic clusters).
   - Generates **20 realistic non-branded search/AI queries** a real buyer types *before* knowing this specific brand name — spanning:
     - ~6 role/use-case specific queries (e.g., specific job roles, templates, or workflows the product's core engine supports),
     - ~6 category/best-tool queries (e.g., `"best AI <category> tool for <persona>"`),
     - ~4 how-to / rubric / problem queries,
     - ~4 workflow-specific capability queries.
   - Rules: NEVER mention `productName` or `domain` in the 20 questions (that would make it a branded query rather than discovery!), keep questions 4–11 words like real human queries, and never hardcode `everyround` or interview examples in the playbook text.
2. `playbooks/scoreboard.md` (`runner: interaction`, `model: gemini-4-hydrogen`, `tools: ["google_search"]`):
   - System/prompt instructions asking Gemini to answer the buyer's question directly and practically, recommending specific tools, guides, or resources with grounded web citations.
   - Keep answers concise (~120–180 words) so each search-grounded call completes in **3–6 seconds**!

**Verify**: `test -f playbooks/buyer-questions.md && test -f playbooks/scoreboard.md` → exit 0.

### Step 2: Build concurrent streaming scoreboard executor (`src/pipeline/events.ts` & `src/pipeline/scoreboard.ts`)

1. Create `src/pipeline/events.ts`:
   - Defines `RunEvent` union:
     - `{ type: "stage.update"; stage: string; status: "running" | "done" | "error"; message?: string; timestamp: string }`
     - `{ type: "understand.ready"; data: SiteUnderstanding }`
     - `{ type: "scoreboard.row"; row: ScoreboardRow; completed: number; total: number; citedCount: number }`
     - `{ type: "tests.frozen"; data: FrozenTestSet }`
     - `{ type: "baseline.row"; item: EvaluationItem; score: number; completed: number; total: number }`
     - `{ type: "patch.ready"; data: PatchSummary; diff: string }`
     - `{ type: "preview.ready"; previewUrl: string }`
     - `{ type: "after.row"; item: EvaluationItem; score: number; completed: number; total: number }`
     - `{ type: "run.completed"; meta: RunManifest }`
     - `{ type: "run.error"; error: string; stage: string }`
   - Every emitted `RunEvent` appends one JSON line to `runs/<id>/events.jsonl` AND broadcasts to active in-memory SSE subscribers for `runId`. When an SSE client connects to `GET /api/runs/:id/events`:
     - First replay all existing lines from `runs/<id>/events.jsonl` in order!
     - If `meta.json` `status` is still `"running"`, stay open and stream new live events (with a `: heartbeat\n\n` comment every 15s so Cloud Run / proxies never drop idle SSE connections) until `run.completed` or `run.error`.
     - If `meta.json` `status` is `"completed"` or `"failed"`, close cleanly after replaying `events.jsonl`! (This makes page reloads and stage-demo cached fallback 100% seamless!)
2. Create `src/pipeline/scoreboard.ts`:
   - Runs `buyer-questions.md` via `PlaybookRunner` (takes ~4–6s with `thinking_level: "low"`).
   - Immediately fans out the 20 questions across a worker pool of **concurrency = 4** (`opts.concurrency ?? 4`), calling `scoreboard.md` + `runSearchGroundedQuery`.
   - As *each* individual question resolves (do NOT `Promise.all` wait for all 20 before emitting!):
     - Determines `targetCited` (true if any citation's normalized domain matches `targetDomain` or a subdomain of `targetDomain`, OR as secondary signal track `mentionedWithoutLink` separately while keeping `targetCited` strictly grounded on `url_citation` URLs + domain match).
     - Computes `targetRank` (1-based index in unique cited domains if cited, else `null`).
     - Emits `scoreboard.row` immediately via `RunEventBus`!
   - After all 20 complete, computes rival domain tallies (`competitorTallies: Array<{ domain: string; count: number }>` sorted descending) and writes `runs/<id>/scoreboard.json`.

Write unit tests in `src/pipeline/scoreboard.test.ts` verifying:
- Out-of-order question completions emit `scoreboard.row` incrementally (`completed: 1..N`) before slower questions finish.
- `targetCited`, `targetRank`, and `competitorTallies` compute accurately across subdomains (`docs.example.com` matches `example.com`, while `notexample.com` does NOT match `example.com`!).
- `events.jsonl` replay delivers every historical event to late-joining subscribers.

**Verify**: `bun run typecheck && bun run test` → exits 0.

### Step 3: Build Hono API (`src/server/app.ts`, `src/server/routes/runs.ts`, `src/server/index.ts`)

Create `src/server/app.ts` and `src/server/routes/runs.ts`:
- `GET /api/health` → `{ ok: true, hasServerKey: Boolean(process.env.GEMINI_API_KEY) }` (never returns the key itself!).
- `POST /api/runs`:
  - Body: `{ url: string; questionCount?: number }` (`questionCount` defaults to 20, clamped `5..25` so live demos can also run fast 10-question runs if desired).
  - Reads optional `x-gemini-api-key` header (BYO key overrides server env key in memory for that run ONLY; never written to `meta.json` or `events.jsonl`!).
  - Generates `runId` (`<YYYYMMDD-HHmmss>-<domain-slug>-<4hex>`), initializes `runs/<runId>/meta.json`, fires the async pipeline (`crawl` → `understand` → `scoreboard`, with clean placeholders for Plan 004/005 stages), and immediately returns `202 Accepted` with `{ runId, status: "running" }`.
- `GET /api/runs`: lists runs in `runs/` sorted newest-first (with `demo-*` pinned at top or tagged `isDemo: true`), returning summary metadata + baseline/after/scoreboard counts when present.
- `GET /api/runs/:id`: returns aggregated run snapshot (`meta`, `crawl`, `understand`, `scoreboard`, `frozenTests`, `baseline`, `patchSummary`, `diff`, `after`).
- `GET /api/runs/:id/events`: Hono `streamSSE` endpoint replaying `events.jsonl` + streaming live `RunEvent`s (`event: message` or typed `event: <type>` — use standard `data: JSON.stringify(event)\n\n` so browser `EventSource.onmessage` handles every event cleanly with one parser!).

Write API tests in `src/server/app.test.ts` testing `GET /api/health`, `POST /api/runs` validation (rejecting missing/localhost URLs, never persisting `x-gemini-api-key` to disk!), `GET /api/runs`, and `GET /api/runs/:id/events` SSE replay on a fixture run directory.

**Verify**: `bun run typecheck && bun run test` → exits 0, all server & SSE tests pass.

## Test plan

- `src/pipeline/scoreboard.test.ts`: streaming emission order, strict domain-boundary matching (`noteveryround.live` ≠ `everyround.live`), competitor frequency tallies, `events.jsonl` persistence.
- `src/server/app.test.ts`: health endpoint, `POST /api/runs` SSRF & input validation, BYO key non-persistence check (assert key string never appears in any file under `runs/<id>/`), SSE replay stream format.
- Verification: `bun run test` → all suites pass.

## Done criteria

- [ ] `bun run typecheck` exits 0
- [ ] `bun run test` exits 0 with `scoreboard.test.ts` and `app.test.ts` passing
- [ ] `playbooks/buyer-questions.md` and `playbooks/scoreboard.md` exist with zero hardcoded brand names
- [ ] Security check: unit test explicitly verifies a synthetic `x-gemini-api-key` header value is NOT written anywhere inside `runs/<id>/`
- [ ] Only in-scope files were created/modified (`git status`)
- [ ] `plans/README.md` status row for Plan 003 updated

## STOP conditions

- If live timing with `GEMINI_API_KEY` on `https://everyround.live` exceeds **45 seconds to the first `scoreboard.row`**, STOP and inspect stage timings (`crawl` + `understand` + `buyer-questions` + first `scoreboard` call) before proceeding; ensure `thinking_level: "low"` is active on `understand` and `buyer-questions` and crawler timeouts are ≤ 8s.
- If `@google/genai` rate-limits at concurrency 4 on `google_search`, drop default concurrency to 3 with exponential backoff on `429 RESOURCE_EXHAUSTED`.

## Maintenance notes

- Keep SSE framing on standard default `data: <json>\n\n` messages so `EventSource` in React (`es.onmessage`) receives all events in strict causal order without needing 10 separate `.addEventListener(...)` bindings.
- Never log `x-gemini-api-key` in request middleware or `/runs/<id>/logs/`.
