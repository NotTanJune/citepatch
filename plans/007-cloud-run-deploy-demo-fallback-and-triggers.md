# Plan 007: Package Cloud Run `Dockerfile`, capture `everyround.live` fallback run, wire scheduled trigger stretch goal, and write `README.md`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat de49f31..HEAD -- Dockerfile .dockerignore README.md src/server/routes/triggers.ts playbooks/ runs/demo-everyround/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: `plans/006-impeccable-frontend-lta-interchange.md`
- **Category**: direction
- **Planned at**: commit `de49f31`, 2026-12-05

## Why this matters

Turns the working app into a stage-bulletproof hackathon demo and open-source release:
1. **Cached live fallback (`runs/demo-everyround/`):** Having a real, complete `everyround.live` run committed under `runs/demo-everyround/` guarantees the presenter can open directly onto the `everyround.live` scoreboard on stage, replay any stage instantly if Wi-Fi hiccups, AND trigger a live patch + proof (or fast 10-question run) right in front of the judges.
2. **One-click Cloud Run deploy (`gdp-event-7cxj4p`, `asia-southeast1`):** Satisfies *"Cloud Run deploy works from the README with only a Gemini key"* AND gives the deployed container its own public `https://*.run.app/preview/<id>/*` origin so `url_context` works with zero external GCS setup required for open-source users!
3. **Stretch goal (#10):** Wiring Gemini Managed Agents' native Cron Triggers (`client.v1beta.triggers.create`) adds one-click scheduled weekly scoreboard re-runs in ~60 lines of code.

## Current state

- After Plan 006:
  - Full 9-step backend (`src/`) + 9 playbooks (`playbooks/*.md`) + `/impeccable` React frontend (`app/`) + `DESIGN.md` are built and tested.
  - `.gitignore` already whitelists `!runs/demo-*` so `runs/demo-everyround/` can be committed cleanly.
- `Dockerfile`, `.dockerignore`, `README.md`, and `src/server/routes/triggers.ts` do not exist yet.
- GCP project `gdp-event-7cxj4p` (project number `40179986580`, $50 credits) is available for Cloud Run deployment in Singapore (`asia-southeast1`).

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Build full app | `bun run build` | builds `app/dist` and `dist/server`, exit 0 |
| Typecheck & test | `bun run typecheck && bun run typecheck:app && bun run test` | exit 0, all suites pass |
| Cloud Run deploy | `gcloud run deploy justbuildlah --source . --project gdp-event-7cxj4p --region asia-southeast1 --allow-unauthenticated --set-env-vars GEMINI_API_KEY=...` *(pass key via `--env-vars-file` or Secret Manager, NEVER inline in git history)* | prints `Service URL: https://justbuildlah-...asia-southeast1.run.app` |

## Scope

**In scope**:
- `package.json` (modify — add `"build:server": "tsc -p tsconfig.build.json"` and `"build": "bun run build:app && bun run build:server"`)
- `tsconfig.build.json` (create — emits `dist/` excluding `*.test.ts` and `scripts/`)
- `Dockerfile` (create)
- `.dockerignore` (create)
- `src/server/routes/triggers.ts` (create — Stretch Goal #10: weekly cron trigger creation & listing via `client.v1beta.triggers`)
- `src/server/routes/triggers.test.ts` (create)
- `src/server/app.ts` & `app/src/components/LtaHeader.tsx` (small wiring if needed to expose `"Schedule Weekly Re-run"` button)
- `runs/demo-everyround/` (create by executing a real full run on `https://everyround.live` — NEVER hand-authored mock JSON!)
- `README.md` (create)

**Out of scope**:
- Changing grading prompts or weakening Frozen-10 test integrity.

## Git workflow

- Work directly on `main` in the repo working tree.
- Commit per logical step (`feat(deploy): ...`, `feat(triggers): ...`, `docs: ...`). Do NOT push unless the operator asks.

## Steps

### Step 1: Add production build scripts, `Dockerfile`, and `.dockerignore`

1. Create `tsconfig.build.json` extending `tsconfig.json` (`"rootDir": "src"`, `"outDir": "dist"`, `"exclude": ["**/*.test.ts", "scripts"]`) and verify `bun run build` compiles `app/dist` + `dist/server/index.js`.
2. Ensure `src/server/app.ts` auto-detects its own public Cloud Run origin from `process.env.PUBLIC_BASE_URL` OR incoming `x-forwarded-proto: https` + `host` headers when not `localhost` / `127.0.0.1`! **Why this is huge:** On Cloud Run, an open-source user who deploys with *only* `GEMINI_API_KEY` automatically gets `https://<service>.run.app/preview/<runId>/*` for `url_context` without needing a GCS bucket at all!
3. Create multi-stage `Dockerfile`:
   - Stage 1 (`node:22-bookworm-slim` builder): `bun install --frozen-lockfile`, `bun run build`.
   - Stage 2 (`node:22-bookworm-slim` runner): copies `package*.json`, `bun install --production`, copies `dist/`, `app/dist/`, `playbooks/`, and `runs/demo-*` (creating writable `/app/runs`), sets `ENV NODE_ENV=production PORT=8080`, `EXPOSE 8080`, `CMD ["node", "dist/server/index.js"]`.
4. Create `.dockerignore` excluding `node_modules`, `.git`, `.env*`, `.impeccable/mocks`, `.impeccable/review`, and non-demo `runs/*` (`!runs/demo-*`).

**Verify**: `bun run build && test -f dist/server/index.js && test -f app/dist/index.html` → exits 0.

### Step 2: Implement Stretch Goal #10 — Scheduled Weekly Scoreboard Re-run (`src/server/routes/triggers.ts`)

Using the Gemini Managed Agents Triggers API (`POST /v1beta/triggers` via `client.v1beta.triggers.create`, documented in `antigravity-agent.md` §Triggers):
- Expose `POST /api/runs/:id/schedule`:
  - Body: `{ schedule?: string; timeZone?: string }` (defaults: `schedule: "0 9 * * 1"` — Mondays 09:00, `timeZone: "Asia/Singapore"`).
  - Calls `client.v1beta.triggers.create` binding `antigravity-preview-09-2026` with the run's 20 buyer questions (`questions.json`), `scoreboard.md` instructions, and target domain to write weekly scoreboard snapshots to `/workspace/weekly-scoreboards/`.
  - Persists `{ triggerId, schedule, timeZone, nextRunTime }` to `runs/<id>/schedule.json` (never storing the API key!).
- Expose `GET /api/runs/:id/schedule` to read current schedule status, and wire a clean secondary action (`Schedule Weekly Check`) in the UI header/footer.
- Add unit tests in `src/server/routes/triggers.test.ts` with a mocked `triggers.create` client.

**Verify**: `bun run typecheck && bun run test` → exits 0.

### Step 3: Execute a real `everyround.live` run for `runs/demo-everyround/` and deploy to Cloud Run (`gdp-event-7cxj4p`)

1. With `GEMINI_API_KEY` set, run `bunx tsx scripts/run-e2e.ts https://everyround.live` to produce a **100% real, unmocked** run:
   - Confirm `scoreboard.json` streamed 20 real Search-grounded buyer queries and surfaced role-specific interview question gaps organically.
   - Confirm `frozen-tests.json` locked 10 questions prior to patching.
   - Confirm `after.json` shows a clear, verified score jump over `baseline.json` (e.g., `2/10 → 8/10` or `9/10`), and `patch.diff` is clean and mergeable.
   - Copy/rename that verified run folder to `runs/demo-everyround/` (scrubbing any transient debug logs if large, while keeping `meta.json`, `crawl.json`, `understand.json`, `questions.json`, `scoreboard.json`, `frozen-tests.json`, `baseline.json`, `patch-summary.json`, `patch.diff`, `after.json`, `events.jsonl`, `site-after/`, and `preview-site/`).
2. Deploy to Cloud Run in `gdp-event-7cxj4p` (`asia-southeast1`) if `gcloud` is authenticated for `gdp-event-7cxj4p`:
   - First check `gcloud projects list --filter="projectId=gdp-event-7cxj4p"`. If accessible, deploy with `gcloud run deploy justbuildlah --source . --project gdp-event-7cxj4p --region asia-southeast1 --allow-unauthenticated --memory 1Gi --timeout 300` (setting `GEMINI_API_KEY` from `.env` via `--env-vars-file` temp file outside repo, never echoed in logs).
   - Smoke-test `GET <service-url>/api/health` and `GET <service-url>/preview/demo-everyround/`!

**Verify**: `bun run test` → exits 0, and `runs/demo-everyround/after.json` exists (when `GEMINI_API_KEY` is provided).

### Step 4: Write comprehensive open-source `README.md`

Create `README.md` covering:
1. **One-line pitch & architecture diagram** (`/playbooks`, `/app`, `/preview`, `/runs/<id>/`, `Dockerfile`).
2. **Quickstart (Local & BYO Gemini Key):** `bun install`, `.env.example` → `.env` (or paste key directly in the UI header's BYO Gemini Key bar), `bun run dev`. Document Free-Tier vs Tier-1 notes clearly (including automatic `gemini-3.5-flash-lite` fallback for free-tier Search Grounding and GCS preview sync for local `localhost` dev).
3. **One-Command Cloud Run Deploy (Requires ONLY `GEMINI_API_KEY`):**
   Exact copy-paste `gcloud run deploy` command showing how Cloud Run automatically serves `/preview/<id>/*` over public HTTPS for Gemini `url_context` with zero extra buckets or OAuth setup.
4. **How to Add a Playbook:** Concrete 20-line example showing frontmatter (`name`, `runner`, `model`, `tools`, `schema`, `output_artifact`) + `{{variable}}` templating for both stateless `interaction` playbooks and sandbox `managed-agent` (`patch-*.md`) playbooks.
5. **Honest Methodology & Non-Claims:** How the 10-question test set is SHA-256 frozen prior to patching, why `expectedAnswer` is withheld from the patch agent, symmetric 20-URL discovery for `url_context`, and what a score delta proves (*"the site became easier for AI answers to use and cite"* — not search rankings, traffic, or revenue).

**Verify**: `test -f README.md && grep -q "gcloud run deploy" README.md && grep -q "playbooks/" README.md` → exits 0.

## Test plan

- `src/server/routes/triggers.test.ts`: cron schedule creation, default `Asia/Singapore` timezone, metadata persistence without leaking API key.
- Full repository regression gate: `bun run build && bun run typecheck && bun run typecheck:app && bun run test`.

## Done criteria

- [ ] `bun run build` exits 0 (`dist/server/index.js` and `app/dist/index.html` built)
- [ ] `bun run typecheck && bun run typecheck:app && bun run test` all exit 0
- [ ] `Dockerfile` and `.dockerignore` exist; auto-origin detection from `x-forwarded-proto` + `host` works on Cloud Run without `PREVIEW_GCS_BUCKET`
- [ ] `README.md` documents local BYO key setup, one-command Cloud Run deploy with only a Gemini key, and how to add a playbook
- [ ] Secret scan: `grep -rnE "AIza[0-9A-Za-z_-]{30,}" .` (excluding `.git`) returns ZERO matches
- [ ] `plans/README.md` status row for Plan 007 updated

## STOP conditions

- If `gcloud` is currently authenticated to an account without access to `gdp-event-7cxj4p`, do NOT deploy to another GCP project (`kelpie-*` etc.)! Stop before `gcloud run deploy` and ask the operator to run `gcloud auth login` / confirm the active account for `gdp-event-7cxj4p`.
- Never generate fake/synthetic files inside `runs/demo-everyround/` ("No mocked 'illustrative' screens" is Hard Constraint #1 in the brief). If `GEMINI_API_KEY` is unavailable at execution time, report `BLOCKED: awaiting GEMINI_API_KEY for live demo capture` rather than mocking the run.

## Maintenance notes

- Keep Cloud Run `--timeout 300` (5 minutes) and `--min-instances 1` (or `--cpu-boost` during demo hours) so SSE connections and `/runs/` ephemeral cache stay warm throughout live judging!
