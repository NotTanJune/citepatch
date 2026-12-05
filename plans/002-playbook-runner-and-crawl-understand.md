# Plan 002: Build generic Markdown playbook runner, site crawler, and `understand.md`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat de49f31..HEAD -- src/types/ src/crawler/ src/runner/ playbooks/understand.md scripts/run-understand.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/001-spike-gemini-managed-agent-and-url-context.md`
- **Category**: direction
- **Planned at**: commit `de49f31`, 2026-12-05

## Why this matters

Two core architectural rules govern this open-source project: (1) contributors extend the agent by dropping a markdown file into `/playbooks/*.md` while the runner stays generic, and (2) every pipeline step writes deterministic JSON + file artifacts to `/runs/<id>/` so runs can be inspected, replayed, and used as a live-demo fallback. Pairing the generic runner with a fast 20-page crawler and `playbooks/understand.md` completes items #2 and #3 of the First-Hour task list on `https://everyround.live`.

## Current state

- After Plan 001:
  - `package.json` includes `@google/genai`, `cheerio`, `gray-matter`, `zod`, `tsx`, `vitest`.
  - `src/lib/gemini.ts` provides `createGeminiClient`, `extractCitations`, `runSearchGroundedQuery`, `runUrlContextQuery`, and `ManagedAgentSession`.
- `/playbooks/`, `src/types/`, `src/crawler/`, and `src/runner/` do not exist yet.
- Primary benchmark target (`https://everyround.live`) has a landing page plus help/docs pages; the crawler must cap at ~20 pages, save a clean static HTML mirror to `/runs/<id>/site-before/` (used later for patching & previewing), and extract structured signals (titles, headings, meta descriptions, existing JSON-LD, `llms.txt`, `sitemap.xml`).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `bun run typecheck` | exit 0, 0 errors |
| Unit tests | `bun run test` | exit 0, all Vitest suites pass |
| Run crawl + understand CLI | `bunx tsx scripts/run-understand.ts https://everyround.live` | writes `/runs/<id>/crawl.json`, `/runs/<id>/site-before/*`, and `/runs/<id>/understand.json` |

## Scope

**In scope**:
- `src/types/run.ts` (create — shared Zod schemas & TypeScript types for all `/runs/<id>/` artifacts across Plans 002–007)
- `src/crawler/crawl.ts` (create)
- `src/crawler/crawl.test.ts` (create)
- `src/runner/playbook-runner.ts` (create)
- `src/runner/schemas.ts` (create — registry mapping playbook `schema` names to JSON Schemas + Zod validators)
- `src/runner/playbook-runner.test.ts` (create)
- `playbooks/understand.md` (create)
- `scripts/run-understand.ts` (create)

**Out of scope**:
- Scoreboard, freeze, grading, or patch playbooks (Plans 003–004).
- Hono HTTP server or React UI (Plans 003, 005, 006).
- Hardcoding any domain-specific string like `"everyround"` or `"product manager"` in `src/` or `playbooks/` (strictly forbidden by brief: *"The agent should find that gap itself; don't hardcode it"*).

## Git workflow

- Work directly on `main` in the repo working tree.
- Commit logical units with conventional commit messages (`feat(crawler): ...`, `feat(runner): ...`). Do NOT push.

## Steps

### Step 1: Define shared `/runs/<id>/` artifact schemas in `src/types/run.ts` and `src/runner/schemas.ts`

Create `src/types/run.ts` defining Zod schemas + inferred TS types for the full run ledger stored in `/runs/<id>/`:
- `RunManifest` (`meta.json`): `id`, `targetUrl`, `origin`, `domain`, `status` (`"running" | "completed" | "failed"`), `currentStage`, `createdAt`, `updatedAt`, `previewUrl?: string`, `stageTimings: Record<string, { startedAt: string; completedAt?: string; durationMs?: number }>`.
- `CrawlArtifact` (`crawl.json`): `targetUrl`, `domain`, `crawledAt`, `hasLlmsTxt: boolean`, `hasSitemapXml: boolean`, `pages: Array<{ url: string; path: string; localFile: string; title: string; metaDescription: string; headings: string[]; textExcerpt: string; jsonLdTypes: string[]; wordCount: number }>`.
- `SiteUnderstanding` (`understand.json`): `productName`, `oneLiner`, `whatItDoes`, `targetBuyers: string[]`, `coreCapabilities: string[]`, `currentSiteCoverage: string[]`, `missingTopicClusters: Array<{ topic: string; whyBuyersSearchIt: string; supportedByProduct: boolean }>`.
- `BuyerQuestion` & `ScoreboardRow` (`questions.json`, `scoreboard.json`): `id`, `question`, `intent` (`"category" | "workflow" | "problem" | "comparison"`), `geminiAnswerExcerpt`, `citations: Array<{ url: string; title: string; domain: string }>`, `targetCited: boolean`, `targetRank: number | null`.
- `FrozenTestSet` (`frozen-tests.json`): `lockedAt`, `sha256`, `questions: Array<{ id: string; question: string; expectedAnswer: string; sourceEvidence: string }>`.
- `EvaluationReport` (`baseline.json` / `after.json`): `evaluatedBaseUrl`, `discoveredUrls: string[]`, `score: number`, `total: number`, `items: Array<{ id: string; question: string; expectedAnswer: string; geminiAnswer: string; citedUrls: string[]; correct: boolean; reason: string; decisionConfidence?: number }>`.
- `PatchSummary` (`patch-summary.json`): `filesChanged: Array<{ path: string; action: "added" | "modified"; summary: string; playbook: string }>`, `diffPath: string`, `agentEnvironmentId?: string`, `totalAgentTokens?: number`.

In `src/runner/schemas.ts`, export JSON-Schema compatible objects (remember Gemini 4 Structured Outputs rules: use `type`, `properties`, `required`, `items`, `enum`, `description` — avoid `minLength`/`maxLength`/`uniqueItems`) and matching Zod validators keyed by name (`"understand"`, `"buyer-questions"`, `"freeze-tests"`, `"grade"`).

**Verify**: `bun run typecheck` → exits 0.

### Step 2: Implement fast polite 20-page crawler & mirror writer in `src/crawler/crawl.ts`

Create `src/crawler/crawl.ts` exporting `crawlSite(targetUrl: string, runDir: string, opts?: { maxPages?: number; concurrency?: number }): Promise<CrawlArtifact>`:
1. Normalize `targetUrl` (add `https://` if user pasted bare `everyround.live`, strip hash). Reject private/loopback IPs (`localhost`, `127.*`, `10.*`, `192.168.*`, `169.254.*`) to prevent SSRF when deployed publicly on Cloud Run.
2. Probe `/sitemap.xml` and `/llms.txt` in parallel (`AbortSignal.timeout(8000)`, polite `User-Agent: JustBuildLahVisibilityBot/1.0`). If `/llms.txt` exists (HTTP 200 and non-HTML text), save it to `site-before/llms.txt` and set `hasLlmsTxt = true`. If `/sitemap.xml` exists, save to `site-before/sitemap.xml`, set `hasSitemapXml = true`, and seed same-origin URLs into the BFS queue after the homepage.
3. Crawl up to `maxPages = 20` HTML pages on the same origin (`concurrency = 4`):
   - Rewrite relative `<link href>`, `<img src>`, `<script src>` asset URLs that start with `/` (`href="/assets/..."`) only if needed OR inject `<base href="${origin}/">` into mirrored HTML when no `<base>` exists? **Careful:** If we inject `<base href="${origin}/">`, CSS/JS/images from the original site render cleanly in the visual preview, while internal links to newly added preview pages can use root-relative `/preview/<runId>/...` when served by `/preview`! Save the clean raw HTML to `runs/<id>/site-before/<mappedPath>` (mapping `/` → `index.html`, `/pricing` → `pricing/index.html` or `pricing.html` consistently; record `localFile` in `crawl.json`).
   - Extract `title`, `meta[name="description"]`, `h1`–`h3` headings, JSON-LD `@type` values from `<script type="application/ld+json">`, clean body text excerpt (up to 3,500 chars, scripts/styles stripped), and internal `<a href>` links for BFS discovery.
4. Write `runs/<id>/crawl.json` and return the validated `CrawlArtifact`.

Write unit tests in `src/crawler/crawl.test.ts` using a local mock `fetch` (no live network required in unit tests) covering:
- Bare domain normalization (`everyround.live` → `https://everyround.live/`).
- SSRF rejection (`http://169.254.169.254/latest/meta-data`, `http://127.0.0.1:8080`).
- HTML extraction (`title`, `h1`/`h2`, `FAQPage` JSON-LD detection, internal link BFS cap at `maxPages`), `llms.txt` detection, and writing `site-before/index.html` + `crawl.json`.

**Verify**: `bun run typecheck && bun run test` → exits 0, crawler tests pass.

### Step 3: Build generic Playbook Runner (`src/runner/playbook-runner.ts`) and `playbooks/understand.md`

Design the playbook markdown convention so any contributor can add `/playbooks/<slug>.md` with YAML frontmatter parsed by `gray-matter`:
```markdown
---
name: understand
runner: interaction          # "interaction" | "managed-agent"
model: gemini-4-hydrogen
thinking_level: low          # optional: minimal | low | medium | high (interaction mode only)
tools: []                    # optional: ["google_search", "url_context"]
schema: understand           # optional key in src/runner/schemas.ts (interaction mode only)
output_artifact: understand.json
---
You are analyzing a crawled product website...
Use the crawled site payload below:
{{input_json}}
```

Implement `PlaybookRunner` in `src/runner/playbook-runner.ts`:
- `loadPlaybook(playbookPathOrSlug: string)` — loads `/playbooks/<slug>.md`, validates frontmatter with Zod, and interpolates `{{key}}` template variables from a context object.
- `runPlaybook<T>(slug: string, vars: Record<string, string>, opts: { runDir: string; apiKey?: string; agentEnvId?: string })`:
  - Records start/end timestamps and token usage into `runs/<id>/logs/<slug>-<timestamp>.json` (full prompt, raw output, model, latency, usage).
  - If `runner === "interaction"`: calls `client.v1.interactions.create` with `model`, `system_instruction` (from playbook instructions), `input`, `tools`, `generation_config` (`thinking_config: { thinking_level }` when specified), and `response_format: { type: "text", mime_type: "application/json", schema }` when `schema` is set. Validates JSON output through the registered Zod schema!
  - If `runner === "managed-agent"`: calls `client.v1beta.interactions.create` with `agent: "antigravity-preview-09-2026"`, mounting the playbook markdown under `.agents/skills/<name>/SKILL.md` (when provisioning a new remote environment) or passing `environment: opts.agentEnvId`, with `agent_config: { type: "antigravity", model: frontmatter.model, max_total_tokens: frontmatter.max_total_tokens ?? 350000 }`.
  - Writes validated output to `runs/<id>/<output_artifact>` when `output_artifact` is declared.

Author `playbooks/understand.md`:
- Summarizes what the product actually does, who buys it, concrete capabilities proven by the crawled pages, what topics current pages cover, and 5–8 high-intent topic clusters that buyers search for which the product genuinely supports *in capability* yet fails to address with dedicated indexable pages, FAQs, or `llms.txt` facts.
- Explicitly forbids inventing features the crawled pages don't mention and forbids naming any example company in the prompt.

Create `scripts/run-understand.ts <url>` to run `crawlSite` + `runPlaybook("understand", ...)` into `runs/<timestamp>-<domain>/` and print a clean summary.

Write unit tests in `src/runner/playbook-runner.test.ts` testing frontmatter parsing, `{{variable}}` interpolation, schema validation + artifact persistence to a temp `runDir` with a mocked Gemini client.

**Verify**: `bun run typecheck && bun run test` → exits 0. If `GEMINI_API_KEY` is configured in `.env`, run `bunx tsx scripts/run-understand.ts https://everyround.live` and confirm `understand.json` identifies role-specific interview question gaps organically!

## Test plan

- `src/crawler/crawl.test.ts`: URL normalization, SSRF blocklist, 20-page BFS cap, JSON-LD & `llms.txt` detection, `site-before/` mirror creation.
- `src/runner/playbook-runner.test.ts`: Playbook frontmatter parsing, variable templating, `interaction` vs `managed-agent` dispatch, JSON schema validation, `/runs/<id>/logs/` trace writing.
- Verification: `bun run test` → all suites pass.

## Done criteria

- [ ] `bun run typecheck` exits 0
- [ ] `bun run test` exits 0 with crawler and playbook-runner unit tests passing
- [ ] `playbooks/understand.md` exists and contains zero hardcoded references to `everyround` (`grep -ri "everyround" playbooks/ src/` returns no matches, excluding `*.test.ts` fixtures if any — prefer neutral test fixtures too)
- [ ] Only in-scope files were created/modified (`git status`)
- [ ] `plans/README.md` status row for Plan 002 updated

## STOP conditions

- If `https://everyround.live` blocks standard HTTP `fetch` (e.g., Cloudflare JS challenge returning 403/empty SPA shell with zero text), STOP and report what HTML `https://everyround.live` actually returned so we can decide whether a lightweight headless/Jina/URL-context fallback is required for Step 2.
- If Gemini 4 `response_format` rejects any keyword in `src/runner/schemas.ts` with `400 INVALID_ARGUMENT`, simplify the JSON schema per `structured-output` docs rather than disabling schema validation.

## Maintenance notes

- Keep `PlaybookRunner` completely agnostic to playbook names: adding a 10th playbook later must require zero edits to `playbook-runner.ts` unless a new structured output schema is needed.
