# Setup & Deployment Guide

This guide covers local development, environment configuration, testing, and Google Cloud Run deployment for **CitePatch**.

## Prerequisites
- [Bun](https://bun.sh/) (`bun >= 1.1`)
- `git` installed on `PATH` (used to generate unified patches)
- A [Google AI Studio](https://aistudio.google.com/) `GEMINI_API_KEY` (works on the **Free Tier** with `$0` spend)
- Optional: Google Cloud CLI (`gcloud`) and a GCS bucket for public preview hosting + cross-container site caching

## 1. Install Dependencies
```bash
bun install
```

## 2. Configure Environment
Copy `.env.example` to `.env` and fill in your key:
```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (or BYO in UI) | Google AI Studio key (Free Tier supported) |
| `PREVIEW_GCS_BUCKET` | Optional | Public GCS bucket for patched preview hosting & site cache |
| `GCP_PROJECT_ID` | Optional | GCP project ID for Cloud Run / GCS |
| `ENABLE_SEARCH_GROUNDING` | Optional (`false`) | Set `true` only on Paid Tier to use `google_search` tool |
| `ENABLE_MANAGED_AGENT` | Optional (`false`) | Set `true` only on Paid Tier to use remote Managed Agent sandbox |
| `PORT` | Optional (`8080`) | HTTP server port |

## 3. Run Locally
Development (backend + Vite HMR):
```bash
bun run dev
```

Production build & start (serves both React frontend and Hono API on `:8080`):
```bash
bun run build
bun run start
```

## 4. Run Tests & Typecheck
```bash
bun run typecheck
bun run typecheck:app
bunx vitest run --root app
bun run test
```

End-to-end CLI smoke test on any live URL:
```bash
bunx tsx scripts/run-e2e.ts https://everyround.live
```

## 5. Deploy to Google Cloud Run
```bash
gcloud run deploy justbuildlah \
  --source . \
  --project=<YOUR_GCP_PROJECT_ID> \
  --region=asia-southeast1 \
  --allow-unauthenticated \
  --memory=1Gi \
  --timeout=1800
```

Verify deployment:
```bash
curl -sS https://<YOUR_SERVICE_URL>/api/health
```
