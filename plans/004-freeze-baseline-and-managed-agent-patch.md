# Plan 004: Implement held-out test freezing, baseline URL-context grading, and Managed Agent site patching

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat de49f31..HEAD -- playbooks/freeze-tests.md playbooks/grade.md playbooks/patch-pages.md playbooks/patch-schema.md playbooks/patch-llms-txt.md playbooks/patch-sitemap.md src/pipeline/freeze-and-grade.ts src/pipeline/patch-agent.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: L
- **Risk**: MED
- **Depends on**: `plans/003-streaming-scoreboard-and-sse-api.md`
- **Category**: direction
- **Planned at**: commit `de49f31`, 2026-12-05

## Why this matters

This plan builds the scientific and engineering heart of the product:
1. **Non-circular proof:** Freezing 10 buyer questions (with expected answers grounded in real product facts) *before* any patch is authored—and keeping the frozen expected answers out of the patch agent's prompt—prevents circular "teaching to the exact wording of the test."
2. **Symmetric URL-context grading:** Gemini's `url_context` tool processes at most 20 explicit URLs per call and does **not** crawl nested links; building one deterministic `discoverEvaluationUrls` + `evaluateSite` function now guarantees Step 5 (Baseline) and Step 8 (After) use the **exact** same prompt, URL-discovery rule, and grader.
3. **Real Managed Agent patch:** Using a single `antigravity-preview-09-2026` sandbox session mounted with the 4 patch playbooks (`patch-pages.md`, `patch-schema.md`, `patch-llms-txt.md`, `patch-sitemap.md`) produces real HTML pages, validated JSON-LD, `llms.txt`, `sitemap.xml`, and a mergeable `git diff`.

## Current state

- After Plan 003:
  - `src/runner/playbook-runner.ts` supports both `runner: "interaction"` and `runner: "managed-agent"`.
  - `src/lib/gemini.ts` exposes `runUrlContextQuery` (enforcing ≤ 20 URLs and public HTTPS URLs) and `ManagedAgentSession` (`v1beta`, `antigravity-preview-09-2026`, `environments.files.upload` / `.download`).
  - `src/pipeline/events.ts` supports `tests.frozen`, `baseline.row`, and `patch.ready` SSE events.
- Remaining playbooks (`freeze-tests.md`, `grade.md`, `patch-pages.md`, `patch-schema.md`, `patch-llms-txt.md`, `patch-sitemap.md`) do not exist yet.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `bun run typecheck` | exit 0, 0 errors |
| Unit tests | `bun run test` | exit 0, all Vitest suites pass |
| Test patch + baseline CLI | `bunx tsx scripts/run-patch-check.ts <existing-run-id>` | freezes 10 tests, runs baseline, runs Managed Agent patch, writes `runs/<id>/patch.diff` |

## Suggested executor toolkit

- Consult `gemini-api-dev` (`/Users/nottanjune/.gemini/config/plugins/gemini-skills/skills/gemini-api-dev/SKILL.md`) for `antigravity-preview-09-2026` inline `sources`, `max_total_tokens` (`agent_config`), and POSIX tar archive upload/download via `client.environments.files`.

## Scope

**In scope**:
- `playbooks/freeze-tests.md` (create)
- `playbooks/grade.md` (create)
- `playbooks/patch-pages.md` (create)
- `playbooks/patch-schema.md` (create)
- `playbooks/patch-llms-txt.md` (create)
- `playbooks/patch-sitemap.md` (create)
- `src/pipeline/freeze-and-grade.ts` (create)
- `src/pipeline/freeze-and-grade.test.ts` (create)
- `src/pipeline/patch-agent.ts` (create)
- `src/pipeline/patch-agent.test.ts` (create)
- `scripts/run-patch-check.ts` (create)

**Out of scope**:
- Preview hosting and After-score execution (Plan 005 — which calls `evaluateSite` from `src/pipeline/freeze-and-grade.ts` unchanged!).
- React frontend (Plan 006).

## Git workflow

- Work directly on `main` in the repo working tree.
- Commit per logical step (`feat(eval): ...`, `feat(patch-agent): ...`). Do NOT push.

## Steps

### Step 1: Author `playbooks/freeze-tests.md` and `playbooks/grade.md` + build `src/pipeline/freeze-and-grade.ts`

1. Author `playbooks/freeze-tests.md` (`runner: interaction`, `model: gemini-4-hydrogen`, `thinking_level: low`, `schema: freeze-tests`, `output_artifact: frozen-tests.json`):
   - Inputs: `{{understand_json}}`, `{{crawl_summary_json}}`, `{{scoreboard_json}}`.
   - Selects **exactly 10 buyer questions** drawn from Step 3's scoreboard questions whose answers *should* be discoverable on the product's website based on its real product capabilities (`understand.json`), prioritizing questions where the site was NOT cited on the scoreboard (plus 1–2 baseline questions the site already answers so baseline typically lands realistically around `1/10`–`3/10` rather than an artificial `0/10` if the homepage already covers basics).
   - Writes a concise factual `expectedAnswer` for each question strictly derived from `understand.json` and crawled site truth—**never inventing pricing, SLAs, integrations, or features not present in the crawled facts**.
2. In `src/pipeline/freeze-and-grade.ts`, implement `freezeTestSet(...)`:
   - Runs `freeze-tests.md`, computes `sha256` over the canonical JSON of the 10 `{ id, question, expectedAnswer }` items + `lockedAt` ISO timestamp, writes `runs/<id>/frozen-tests.json` (`chmod 0o444` or integrity hash verified before After grading!), and emits `tests.frozen` SSE event.
3. Implement **symmetric `discoverEvaluationUrls(baseUrl: string): Promise<string[]>`**:
   - Given ANY public base URL (either the live `https://everyround.live` for Baseline OR the public preview URL `https://.../preview/<id>` / GCS prefix for After):
     1) Fetches `${baseUrl}/sitemap.xml` (if 200 XML, extracts `<loc>` URLs mapped onto `baseUrl`),
     2) Fetches `${baseUrl}/llms.txt` (if 200 text, includes `${baseUrl}/llms.txt`),
     3) Fetches `${baseUrl}/` (or `index.html`) and extracts internal `<a href>` links on the same base prefix,
     4) Deduplicates in priority order (`root`, `llms.txt`, `sitemap` URLs, homepage internal links) and slices to **at most 20 URLs** (respecting Gemini `url_context`'s 20-URL hard limit!).
   - Because this exact function runs on both `targetUrl` (Baseline) and `previewUrl` (After), adding `llms.txt`, `sitemap.xml` entries, and homepage footer/resource links in the patch naturally makes the new pages discoverable to `url_context` without rigging the URL list!
4. Author `playbooks/grade.md` (`runner: interaction`, `model: gemini-4-hydrogen`, `thinking_level: low`, `schema: grade`):
   - Takes ONLY `question`, `expectedAnswer`, and `geminiAnswer` (blind to whether `geminiAnswer` came from Baseline or After!).
   - Grades `correct: true` ONLY when `geminiAnswer` substantively answers the question consistent with `expectedAnswer` using facts retrieved from the site (and `correct: false` if `geminiAnswer` hedges that the provided URLs do not mention that role/topic/detail, or contradicts `expectedAnswer`). Returns `correct: boolean` and a crisp one-line `reason: string` (≤ 22 words).
5. Implement `evaluateSite(opts: { baseUrl: string; frozenTests: FrozenTestSet; runDir: string; artifactName: "baseline.json" | "after.json"; eventType: "baseline.row" | "after.row"; apiKey?: string })`:
   - Verifies `frozenTests.sha256` matches the canonical hash of `frozenTests.questions` (throws `TamperedTestSetError` if mutated!).
   - Calls `discoverEvaluationUrls(opts.baseUrl)` once to get the ≤ 20 URLs.
   - Runs the 10 frozen questions at concurrency = 3:
     - Prompt to `runUrlContextQuery` (identical for Baseline and After!):
       `"Answer the following buyer question using ONLY information explicitly found at these URLs from the website:\n${urls.join("\n")}\n\nIf the provided pages do not contain enough specific information to answer confidently, state clearly what is missing rather than guessing.\n\nQuestion: ${q.question}"`
     - Passes `(q.question, q.expectedAnswer, geminiAnswer)` to `grade.md` via `PlaybookRunner`.
     - Emits `baseline.row` / `after.row` SSE event as each question finishes!
   - Writes `runs/<id>/baseline.json` (or `after.json`) and returns `EvaluationReport`.

Write unit tests in `src/pipeline/freeze-and-grade.test.ts` testing:
- SHA-256 integrity verification (`TamperedTestSetError` if a frozen question is modified after lock).
- `discoverEvaluationUrls` capping at 20 URLs and prioritizing `/`, `/llms.txt`, `sitemap.xml` entries, and internal links identically on live vs preview origins.
- Identical prompt construction between `baseline.json` and `after.json` runs.

**Verify**: `bun run typecheck && bun run test` → exits 0.

### Step 2: Author the 4 Patch Playbooks (`patch-pages.md`, `patch-schema.md`, `patch-llms-txt.md`, `patch-sitemap.md`)

Create the 4 markdown playbooks in `/playbooks/` (each mounted as `.agents/skills/<name>/SKILL.md` inside the `antigravity-preview-09-2026` sandbox and auto-discovered by the runner):
1. `playbooks/patch-pages.md`:
   - Instructs the agent to inspect `/workspace/site` and `/workspace/context/gaps.json`, and create **2 to 4 high-quality, human-readable HTML pages** (never more than 4 — brief: *"Generate a few high-quality pages, never hundreds"*) under a clean path (e.g., `/guides/<slug>.html` or `/roles/<slug>.html`), inheriting the existing site's CSS/typography/header/footer styling from `index.html` and adding clean navigation links from `index.html` so both humans and crawlers reach them.
   - Every fact must come strictly from `/workspace/context/understand.json` and the existing site HTML; zero invented pricing, fake testimonials, or unverified claims.
2. `playbooks/patch-schema.md`:
   - Adds valid `application/ld+json` (`SoftwareApplication` / `Organization` + `FAQPage` grounded in real product FAQs) to `index.html` and `FAQPage` / `WebPage` JSON-LD to each newly authored page, and validates every `<script type="application/ld+json">` block with `python3 -m json.tool` inside the sandbox!
3. `playbooks/patch-llms-txt.md`:
   - Creates or updates `/workspace/site/llms.txt` following the standard `llms.txt` markdown specification (`# <Product Name>`, `> <One-line factual summary>`, `## Core Capabilities`, `## Guides & Resources` with canonical URLs and one-line descriptions).
4. `playbooks/patch-sitemap.md`:
   - Creates or updates `/workspace/site/sitemap.xml` as valid XML (`http://www.sitemaps.org/schemas/sitemap/0.9`) listing all existing crawled pages plus the newly added HTML pages, and validates XML syntax with Python `xml.etree.ElementTree` inside the sandbox.

**Verify**: `ls playbooks/patch-*.md | wc -l` → outputs `4`.

### Step 3: Build Managed Agent Sandbox Patch Orchestrator (`src/pipeline/patch-agent.ts`)

Create `src/pipeline/patch-agent.ts` exporting `runManagedPatchAgent(...)`:
1. **Strict non-circularity boundary:** Construct `/workspace/context/gaps.json` containing ONLY `understand.json` + the **topics/questions** where visibility gaps exist—strip `expectedAnswer` from `frozen-tests.json` before uploading to the sandbox so the agent never sees the grader's answer key!
2. Pack `runs/<id>/site-before/` + `context/understand.json` + `context/gaps.json` into a `.tar.gz` buffer in memory (or temp file in `runs/<id>/logs/`).
3. Create **one** Managed Agent session (`agent: "antigravity-preview-09-2026"`, `v1beta`) with:
   - Inline `sources` mounting `.agents/AGENTS.md` + dynamically reading all `playbooks/patch-*.md` files into `.agents/skills/<slug>/SKILL.md` (total size < 50 KB, well under the 2 MB inline limit).
   - `agent_config: { type: "antigravity", model: "gemini-4-hydrogen", max_total_tokens: 350000 }`.
4. Upload and extract `site-before` tar archive to `workspace/site/` via `client.v1beta.environments.files.upload({ environment: envId, path: "workspace/", file: archiveBuffer, extract: true, overwrite: true })` (or create the environment on turn 1, upload the archive, then invoke the patch turn with `environment: envId` — verify exact call sequence against `scripts/spike-gemini.ts` from Plan 001!).
5. Prompt the single Managed Agent turn to:
   - Run `git init && git add -A && git commit -m "baseline"` inside `/workspace/site` (configuring local git user `patchbot@justbuildlah.local`).
   - Execute all mounted patch playbooks (`patch-pages`, `patch-schema`, `patch-llms-txt`, `patch-sitemap`).
   - Run a Python validation script verifying: (a) ≤ 5 new HTML files added, (b) every `<script type="application/ld+json">` parses as valid JSON, (c) `sitemap.xml` parses as valid XML, (d) `llms.txt` is non-empty, and (e) `git diff baseline > /workspace/patch.diff` + `/workspace/patch-summary.json` are written!
   - If `interaction.status === "incomplete"` (hit `max_total_tokens`), send one continuation turn (`previous_interaction_id`, `environment: envId`, `max_total_tokens: 150000`, `input: "Finish validation and write /workspace/patch.diff and /workspace/patch-summary.json"`).
6. Download `/workspace/patch.diff`, `/workspace/patch-summary.json`, and `/workspace/site` tar archive via `client.v1beta.environments.files.download`, extract the patched site into `runs/<id>/site-after/`, save `runs/<id>/patch.diff` and `runs/<id>/patch-summary.json`, and emit `patch.ready` SSE event!

Create `scripts/run-patch-check.ts` and unit tests in `src/pipeline/patch-agent.test.ts` verifying:
- `expectedAnswer` strings from `frozen-tests.json` are stripped from the context archive sent to the sandbox (unit test inspects generated context JSON!).
- Dynamic discovery of `/playbooks/patch-*.md` mounts any newly added `patch-*.md` file into `.agents/skills/` automatically.
- Tar extraction into `runs/<id>/site-after/` safely blocks path-traversal entries (`../` zip-slip protection!).

**Verify**: `bun run typecheck && bun run test` → exits 0, all tests pass.

## Test plan

- `src/pipeline/freeze-and-grade.test.ts`: SHA-256 lock verification, symmetric 20-URL discovery, identical Baseline/After prompt assertion.
- `src/pipeline/patch-agent.test.ts`: answer-key stripping (non-circularity check), dynamic `patch-*.md` mounting, tar path-traversal sanitization, continuation on `status: "incomplete"`.
- Verification: `bun run test` → all suites pass.

## Done criteria

- [ ] `bun run typecheck` exits 0
- [ ] `bun run test` exits 0 with `freeze-and-grade.test.ts` and `patch-agent.test.ts` passing
- [ ] All 6 new playbooks (`freeze-tests.md`, `grade.md`, `patch-pages.md`, `patch-schema.md`, `patch-llms-txt.md`, `patch-sitemap.md`) exist under `/playbooks/` (total 9 `.md` files in `/playbooks/`)
- [ ] Non-circularity unit test proves `expectedAnswer` is never passed to the patch agent
- [ ] Only in-scope files were created/modified (`git status`)
- [ ] `plans/README.md` status row for Plan 004 updated

## STOP conditions

- If `client.v1beta.environments.files.upload` with `extract: true` requires an existing `environment_id` before `interactions.create`, initialize the environment via a lightweight setup call or `POST /v1beta/environments` as documented in `agent-environment.md`—if that returns an unexpected schema error twice, STOP and report the exact SDK response.
- If `antigravity-preview-09-2026` consistently exceeds 500k tokens or 3 minutes on a 14-page site, tighten `AGENTS.md` to forbid broad web browsing during patching (all needed site HTML is already in `/workspace/site/`!).

## Maintenance notes

- `evaluateSite` in `src/pipeline/freeze-and-grade.ts` is the **single source of truth** for both Baseline and After scoring. Never fork a separate "after" evaluator or alter its prompt/URL-discovery logic for previews.
