# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

TypeScript single-container web app: Hono (Node.js 22) backend + Vite + React 19 + Tailwind CSS v4 frontend, using `@google/genai` (>= 3.2.0) Interactions API and Managed Agents (`antigravity-preview-09-2026` on `v1beta`). Deployed to Google Cloud Run (GCP project `gdp-event-7cxj4p`) with GCS public preview sync for local development and built-in `/preview/<runId>/*` static serving in production.

## Users

Founders, growth engineers, technical marketers, and indie product builders evaluating how AI answer engines (starting with Gemini Search Grounding) recommend competitors instead of their product—and wanting concrete, mergeable site changes they can review and ship without handing over publishing keys or OAuth credentials.

## Product Purpose

Paste any public product URL and get an end-to-end, empirically verified AI-visibility patch:
1. Crawl up to ~20 pages and summarize what the product actually does and who buys it.
2. Generate ~20 realistic buyer questions and stream a live Search-grounded scoreboard showing who Gemini cites and whether the target domain appears.
3. Freeze 10 buyer questions whose answers belong on the site before authoring any fixes (preventing circular grading).
4. Score Gemini's baseline answers (e.g., `2/10`) using `url_context` against the live site.
5. Run one Managed Agent (`antigravity-preview-09-2026`) driven by markdown playbooks (`/playbooks/*.md`) to author high-quality gap pages, FAQ + JSON-LD structured data, `llms.txt`, and `sitemap.xml` updates as a clean git diff.
6. Serve the patched site at a public preview URL and re-run the identical 10 frozen questions with `url_context` to prove the after score (e.g., `9/10`) side-by-side before one-click `.diff` / `.zip` download.

## Positioning

Unlike AI-SEO dashboards that stop at vanity visibility charts or content mills that auto-publish hundreds of low-grade pages, this open-source agent locks a held-out 10-question test set *before* writing code, produces a small human-reviewed git patch via extensible markdown playbooks, and runs the before/after `url_context` proof itself. It claims only what it proves: "the site became easier for AI answers to use and cite"—never rankings, traffic, or revenue.

## Operating Context

- **Live demo & daily tool workflow:** Single-URL entry with zero onboarding questionnaire; first streaming scoreboard row must appear within 30–60 seconds.
- **Primary demo benchmark:** `everyround.live` (an AI interview question generator whose landing/help pages miss role-specific searches such as "product manager interview questions" — discovered organically by the agent, never hardcoded).
- **Replayable run ledger:** Every pipeline step persists JSON and file artifacts under `/runs/<id>/` for deterministic replay, inspection, and stage-demo fallback.
- **Open-source extensibility:** Contributors add capabilities by dropping a `.md` file into `/playbooks/` without modifying orchestration frameworks.

## Capabilities and Constraints

- **Single Managed Agent:** Uses `antigravity-preview-09-2026` with markdown playbooks (`/playbooks/*.md`); no multi-agent frameworks, no Google Search Console, no Analytics, and no OAuth.
- **Human-in-the-loop publishing:** Never auto-publishes; outputs a git-style diff viewer, live preview URL, and one-click `.zip` / `.diff` patch download. Generates a few high-quality pages targeting real gaps, never hundreds.
- **BYO Gemini Key + GCP Credits:** Supports user-supplied Gemini API keys (including free-tier fallback handling where Search Grounding model availability differs) as well as server-configured keys on Cloud Run (`gdp-event-7cxj4p`).
- **URL Context constraint:** Preview URLs tested by Gemini `url_context` must resolve on public HTTPS origins (Cloud Run `*.run.app/preview/<id>/*` or public GCS object URLs), never `localhost` or tunnel domains (`ngrok`, `pinggy`), and pass up to 20 symmetrically discovered URLs per call.

## Evidence on Hand

- Build brief and verification rules in `/Users/nottanjune/Downloads/handout.md`.
- Live target site `https://everyround.live` for real crawl, Search grounding citations, baseline/after `url_context` grading, and diff generation.
- No customer testimonials, commercial pricing tiers, or traffic/ranking lift claims exist and none may be fabricated.

## Product Principles

1. **Stream proof fast:** Put live Search-grounded buyer questions and real competitor citations on screen within seconds of URL submission.
2. **Lock the test before writing the fix:** Freeze the 10-question evaluation set visibly prior to patch generation so the before/after delta cannot be gamed.
3. **Small, reviewable patches over content spam:** Ship a surgical git diff (2–4 gap pages, valid FAQ/Product JSON-LD, `llms.txt`, `sitemap.xml`) that an engineer would actually merge.
4. **Identical yardstick:** Run the exact same prompt, URL-discovery rule, and grader schema on both the current site and the preview copy, logging every step to `/runs/<id>/`.
