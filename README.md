# CitePatch

Paste any website URL and CitePatch checks whether AI assistants mention your product when people search for what you build. It writes the missing pages and metadata as a clean git patch, previews the updated site, and verifies the improvement before you merge anything.

**Live demo:** https://justbuildlah-40179986580.asia-southeast1.run.app

## Demo

<!-- Drag and drop your demo video (.mp4 or .mov) here in GitHub -->
> *Demo video coming soon.*

## What it does

- Reads your site and tests 20 real questions people ask AI tools to see where competitors show up instead of you.
- Locks 10 benchmark questions before writing any code, then grades your current live site against them.
- Generates focused topic guides, structured FAQ data, an `llms.txt` file, and an updated `sitemap.xml` using only facts already on your site.
- Hosts a live preview of the patched site and re-runs the same 10 locked questions to prove the score went up.
- Never auto-publishes; you inspect the diff, preview the pages, and download the `.diff` or `.zip` when you are ready.
- Caches unchanged sites so repeat scans replay in about 20 seconds, and automatically re-runs when your homepage changes.

## How it works

![CitePatch pipeline diagram](docs/architecture.svg)

## Docs

- **[Setup and Deployment](docs/SETUP.md):** Explores local installation with Bun, required environment variables, running the test suite, and deploying to Google Cloud Run.
- **[Playbooks](playbooks/README.md):** Explores the 9 Markdown prompts that drive crawling, question generation, grading, and patch authoring, including how to edit or add new ones.
- **[Frontend App](app/README.md):** Explores the React workspace, live progress stream, AI Discovery and Patch Proof panes, and frontend test commands.
