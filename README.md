# JustBuildLah (AI-Visibility Patch Agent)

Paste a URL. An open-source Gemini 4 agent shows who Gemini recommends instead of you, locks a 10-question test set before writing a line of code, authors a surgical site patch (new gap pages, JSON-LD structured data, `llms.txt`, `sitemap.xml`) as a mergeable git diff, serves a live preview, and proves the patch worked with an identical before/after URL-context test.

## Architecture

![JustBuildLah 9-Step Pipeline (Excalidraw)](docs/architecture.svg)

> Editable source: [docs/architecture.excalidraw](docs/architecture.excalidraw) (open in [excalidraw.com](https://excalidraw.com) to inspect or modify).

There are **9 pipeline steps** (8 execution stages plus human approval/export), persisted step-by-step under `runs/<id>/`:

- **`playbooks/`**: 9 Markdown instruction files with YAML frontmatter (`understand.md`, `buyer-questions.md`, `scoreboard.md`, `freeze-tests.md`, `grade.md`, `patch-pages.md`, `patch-schema.md`, `patch-llms-txt.md`, `patch-sitemap.md`). Add a new `.md` file to extend the agent without modifying orchestration code.
- **`src/crawler/` & `src/runner/`**: Polite 20-page BFS site crawler (`site-before/` mirror) and generic Markdown playbook runner (`@google/genai` `>= 3.2.0` Interactions API + `antigravity-preview-09-2026` Managed Agent support).
- **`src/pipeline/`**: Concurrent SSE scoreboard, SHA-256 locked 10-question test freezer, symmetric `<= 20`-URL `url_context` evaluator (Baseline vs. After), and non-circular patch orchestrator (`expectedAnswer` stripped before patching).
- **`src/server/` & `src/preview/`**: Hono API server with SSE replay (`events.jsonl`), `/preview/:runId/*` static preview hosting (plus public GCS sync for local dev), `.diff` / `.zip` export, and weekly cron trigger scheduling (`/api/runs/:id/schedule`).
- **`app/`**: React 19 + Tailwind CSS v4 frontend styled with a Singapore LTA MRT Interchange & Cap-Pill system (`NS` Red uncited, `EW` Green cited, `CC` Amber sealed test lock, `DT` Blue primary actions, `TE` Brown patch stage).
- **`runs/<id>/`**: Replayable artifact ledger (`crawl.json`, `understand.json`, `questions.json`, `scoreboard.json`, `frozen-tests.json`, `baseline.json`, `patch-summary.json`, `patch.diff`, `after.json`, `events.jsonl`).
- **`Dockerfile`**: Multi-stage production container for one-command Google Cloud Run deploy.

## Quickstart (Local + BYO Gemini Key)

### Prerequisites
- [Bun](https://bun.sh) (`>= 1.3`) and Node.js (`>= 22`)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) (works on **Free Tier** out of the box!)

### 1. Install & Configure
```bash
bun install
cp .env.example .env
# Add your GEMINI_API_KEY=... to .env (or paste it directly in the UI header's BYO Gemini Key bar)
```

### 2. Run Locally
```bash
# Terminal 1: Backend API + /preview server (port 8080)
bun run dev:server

# Terminal 2: Vite React UI (port 5173, proxies /api and /preview to :8080)
bun run dev:app
```

Or build and serve everything from one process at `http://localhost:8080`:
```bash
bun run build
bun run start
```

### Free Tier vs. Paid Tier Notes
- **Free Tier (default, $0):** Runs `understand`, `buyer-questions`, `scoreboard`, `freeze-tests`, `grade`, `url_context` Baseline/After evaluations, and local playbook `git diff` patching using `gemini-4-hydrogen` (with automatic `gemini-3.5-flash-lite` fallback on transient spikes).
- **Paid Tier 1 (optional opt-in):** Set `ENABLE_SEARCH_GROUNDING=true` to enable live Google Search Grounding (`google_search` tool, 5,000 free queries/month on Tier 1) and `ENABLE_MANAGED_AGENT=true` to run patching inside Google's `antigravity-preview-09-2026` remote Linux sandbox.
- **Local Preview URLs (`url_context`):** Gemini `url_context` blocks `localhost` and tunneling services (`ngrok`, `pinggy`). In local dev, set `PREVIEW_GCS_BUCKET` (with public `objectViewer` access) so preview snapshots sync to `https://storage.googleapis.com/<bucket>/runs/<id>/`. On Cloud Run, the server auto-detects its `https://*.run.app` origin and serves `/preview/<id>/*` directly with zero extra buckets.

### Verification Commands
```bash
bun run typecheck
bun run typecheck:app
bun run test
bun run build
```

## One-Command Cloud Run Deploy

Deploy to Google Cloud Run with only your Gemini API key:

```bash
gcloud run deploy justbuildlah \
  --source . \
  --region asia-southeast1 \
  --allow-unauthenticated \
  --memory 1Gi \
  --timeout 300 \
  --set-env-vars GEMINI_API_KEY=YOUR_KEY_HERE
```

## How to Add a Playbook

Create a new Markdown file under `playbooks/<slug>.md` with YAML frontmatter:

```markdown
---
name: custom-audit
runner: interaction
model: gemini-4-hydrogen
thinking_level: low
schema: understand
output_artifact: understand.json
---

Analyze the crawled website payload below and extract factual capabilities only.

{{input_json}}
```

For patch playbooks (`playbooks/patch-*.md`), the orchestrator automatically discovers every `patch-*.md` file in `playbooks/` and applies it during the patch stage.

## Methodology & Non-Claims

1. **Held-out test lock:** 10 buyer questions and factual expected answers are SHA-256 sealed in `frozen-tests.json` before any patch is written, and `expectedAnswer` is stripped before the patch generator runs.
2. **Identical yardstick:** Baseline and After evaluations use the exact same `discoverEvaluationUrls` rule (`<= 20` URLs from `/`, `/llms.txt`, `sitemap.xml`, and homepage links), the exact same `url_context` prompt, and the exact same blind `grade.md` rubric.
3. **Human approval only:** Patches are never auto-published; review the unified diff and download `.diff` or `.zip` manually.
4. **Honest claim:** A score jump (for example `2/10` to `9/10`) proves **the site became easier for AI answers to use and cite**. It does not claim search rankings, traffic, or revenue lift.
