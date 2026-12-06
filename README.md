# CitePatch

CitePatch is an open-source, self-hosted Gemini agent that checks whether AI assistants mention your product when people search for what you build. Paste any website URL, and CitePatch writes the missing pages and metadata as a clean git patch, then verifies the before and after score before you merge anything.

## Demo

https://github.com/user-attachments/assets/73700299-df66-4a8f-88e7-6dc87acc052a

## What it does

- Reads your site and tests 20 real questions people ask AI tools without your URL to see where competitors appear instead of you.
- Locks 10 benchmark questions with a SHA-256 hash before writing any code, then grades your live site through Gemini URL Context for a Before score.
- Generates focused topic guides, structured FAQ data, an `llms.txt` index, and an updated `sitemap.xml` using only facts already on your site.
- Stages an isolated copy of the patched site and grades the same 10 locked questions again to prove the After score went up.
- Never auto-publishes. You inspect the collapsible git diff, compare Before and After grader reasons side by side, and download the `.diff` or `.zip` bundle when you are ready.
- Caches unchanged sites by homepage content hash so repeat scans replay in about 20 seconds, and runs a fresh audit automatically whenever your homepage changes.

## How it works

![CitePatch pipeline diagram](docs/architecture.svg)

## Self-hosting and local setup

CitePatch runs locally on your machine with Bun and a Free-Tier Google AI Studio API key ($0 spend), or self-hosted in your own Docker / Google Cloud Run container.

### Prerequisites

- [Bun](https://bun.sh/) (`bun >= 1.1`)
- `git` installed on `PATH` (used to generate unified patches)
- A [Google AI Studio](https://aistudio.google.com/) `GEMINI_API_KEY` (Free Tier works out of the box)
- Optional: a public Google Cloud Storage bucket (`PREVIEW_GCS_BUCKET`) so Gemini URL Context can fetch staged patched copies during After grading

### Quick start

```bash
git clone https://github.com/NotTanJune/citepatch.git
cd citepatch
bun install
cp .env.example .env
```

Add your `GEMINI_API_KEY` to `.env`, then build and start the server:

```bash
bun run build
bun run start
```

Open `http://localhost:8080` in your browser. You can also run backend and frontend in dev mode with hot reload:

```bash
bun run dev
```

### Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes (or enter in UI) | none | Google AI Studio key. Can also be entered per-session via the key icon in the top bar. |
| `PREVIEW_GCS_BUCKET` | Optional | none | Public GCS bucket used to host staged patched pages for URL Context grading and cross-container cache persistence. |
| `GCP_PROJECT_ID` | Optional | none | GCP project ID when using GCS or Cloud Run. |
| `ENABLE_SEARCH_GROUNDING` | Optional | `false` | Set `true` on a Paid Tier Gemini key to enable the `google_search` tool on the 20-query scoreboard. |
| `ENABLE_MANAGED_AGENT` | Optional | `false` | Set `true` on a Paid Tier Gemini key to run patching inside a remote Managed Agent sandbox instead of the local playbook runner. |
| `PORT` | Optional | `8080` | Port for the Hono server and React UI. |

### Run tests and typecheck

```bash
bun run typecheck
bun run typecheck:app
bunx vitest run --root app
bun run test
```

Run an end-to-end CLI audit on any URL:

```bash
bunx tsx scripts/run-e2e.ts https://example.com
```

### Deploy your own Cloud Run instance

The included [Dockerfile](Dockerfile) packages both the React frontend (`app/dist`) and the Hono API server into one container:

```bash
gcloud run deploy citepatch \
  --source . \
  --project=<YOUR_GCP_PROJECT_ID> \
  --region=asia-southeast1 \
  --allow-unauthenticated \
  --memory=1Gi \
  --timeout=1800
```

## Playbooks and docs

All 9 audit, grading, and patching steps live as plain Markdown files with YAML frontmatter in [`playbooks/`](playbooks/). You can edit prompts, swap models, or add new playbooks without touching TypeScript code.

- **[Setup and Deployment](docs/SETUP.md):** Detailed environment configuration, testing commands, and Cloud Run deployment notes.
- **[Playbooks](playbooks/README.md):** Explores all 9 Markdown prompts, YAML frontmatter options, and strict JSON Schema validation.
- **[Frontend App](app/README.md):** Explores the React workspace, live SSE activity monitor, AI Discovery and Patch Proof panes, and frontend tests.
