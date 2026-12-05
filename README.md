# CitePatch

**CitePatch** is an open-source Gemini agent that audits why AI assistants skip your website in buyer answers, writes a grounded, mergeable `git diff` patch, and proves with non-circular before/after grading that your site became easier for AI answers to use and cite.

- **Live Demo:** https://justbuildlah-40179986580.asia-southeast1.run.app
- **Repository:** https://github.com/NotTanJune/citepatch

---

## Demo Video

<!-- Upload your demo video here (drag-and-drop an .mp4/.mov into GitHub's README editor) -->
> *Demo video coming right here.*

---

## Top Capabilities

- **Live 20-Query AI Citation Scoreboard (`UN` -> `SB`):** Crawls any public URL, extracts verified product facts, and streams 20 unbranded buyer discovery queries live over SSE to show where competitors get cited instead of you.
- **Non-Circular Frozen Benchmark (`F10` -> `BL`):** Locks 10 buyer questions with a SHA-256 hash *before* any patch is written, hides expected answers from the patcher, and grades the current live site via Gemini `url_context` (`Side A`).
- **Grounded Multi-File Git Patch (`PD`):** Authors 2 to 4 factual guide pages, injects `SoftwareApplication` + `FAQPage` JSON-LD into `index.html`, generates `llms.txt`, and updates `sitemap.xml` strictly from crawled site truth (zero invented claims).
- **Live Rendered Preview & Side B Proof (`AP`):** Publishes the patched site to a public preview URL, renders it live inside the app, and re-runs the exact same 10 locked questions via Gemini `url_context` to prove citation lift (`Side B`).
- **Smart Content-Hash Site Cache:** Checks a lightweight SHA-256 homepage fingerprint on repeat scans; if the site has not changed, replays the verified audit with smooth live animations in ~20 seconds while automatically running a fresh audit whenever the site updates.
- **Human-in-the-Loop Control:** Zero auto-publishing. Inspect collapsible diffs, preview rendered pages, download `.diff` or `.zip` bundles, or schedule weekly re-checks.
- **Markdown-Driven Extensibility:** Powered by 9 inspectable Markdown playbooks in `/playbooks/`.

---

## Pipeline Architecture

![CitePatch Pipeline Architecture](docs/architecture.svg)

Editable Excalidraw source: [`docs/architecture.excalidraw`](docs/architecture.excalidraw)

---

## Documentation & Guides

- **[Setup, Environment, Tests, & Cloud Run Deploy (`docs/SETUP.md`)](docs/SETUP.md):** How to install with `bun`, configure `.env` (Free Tier `$0` supported), run tests, and deploy to Google Cloud Run.
- **[Playbooks Guide (`playbooks/README.md`)](playbooks/README.md):** Overview of all 9 Markdown playbooks, YAML frontmatter, and strict JSON Schema validation.
- **[Frontend Workspace (`app/README.md`)](app/README.md):** React + Tailwind v4 UI components, acronym stage pills (`UN`, `SB`, `F10`, `BL`, `PD`, `AP`), and live SSE activity monitor.
