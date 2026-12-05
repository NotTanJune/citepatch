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

Source diagram: [`docs/architecture.excalidraw`](docs/architecture.excalidraw)

## Docs

- [Setup, environment variables, tests, and Cloud Run deployment](docs/SETUP.md)
- [Playbooks: the 9 Markdown prompts that drive the agent](playbooks/README.md)
- [Frontend app: React workspace and live progress stream](app/README.md)
