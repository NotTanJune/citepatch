# Stage Demo Script (3 Minutes, JustBuildLah)

**Claim Discipline:** Always say *"the site became easier for AI answers to use and cite."* Never claim search rankings, traffic, or revenue.

---

## Pre-Stage Checklist (5 Minutes Before Demo)
1. Confirm `bun run build && bun run start` is running on `http://localhost:8080` (or your Cloud Run `https://*.run.app` URL).
2. Open the app in a clean browser window at `1440x900` with the cached `everyround.live` run (`runs/demo-everyround/`) pre-loaded as fallback.
3. Keep `everyround.live` and one fast backup URL ready in your clipboard.
4. Keep one terminal tab hidden behind the browser in case you want to show `ls playbooks/` (9 `.md` files) or `git apply` on the downloaded `.diff`.

---

## Live Demo Flow

### 0:00 - 0:30 | The Hook & Problem
- **Show:** Top LTA-inspired header with `https://everyround.live` and the **Live Search Scoreboard** on the left.
- **Say:**
  > "When buyers ask AI tools 'what are the best product manager interview questions' or 'how to practice eye contact for video interviews', Gemini recommends competitors like TryExponent or Interviewing.io, even when EveryRound's app already supports those workflows. JustBuildLah is an open-source Gemini 4 agent that finds those gaps, writes a mergeable site patch, and proves the patch worked."

### 0:30 - 1:05 | Live Scoreboard & Non-Circular Test Lock
- **Show:** Point to the **6-stop MRT Interchange Strip** (`JB1 Understand` -> `NS2 Scoreboard` -> `CC3 Freeze 10` -> `NS4 Baseline` -> `TE5 Patch Diff` -> `EW6 After Proof`), then paste a URL (or step through the live `everyround.live` scoreboard streaming row by row).
- **Say:**
  > "Notice the Circle-Amber `CC3` lock: before writing a single line of patch code, the agent freezes 10 buyer questions whose answers belong on the site, seals them with a SHA-256 hash, and strips the expected answers so the patcher cannot cheat to the test."

### 1:05 - 1:45 | Baseline Score (`Side A`) & Surgical Git Diff
- **Show:** Click **Side A (Baseline)** and one failed `Q01` row to expand Gemini's `url_context` answer on the live site (`e.g. 2/10`), then switch to the **Git Diff** pane (`roles/...`, `index.html` FAQ JSON-LD, `llms.txt`, `sitemap.xml`).
- **Say:**
  > "On the live site via `url_context`, Gemini only answers 2 of 10 because the capabilities aren't surfaced in crawlable pages or structured data. Driven by 9 plain Markdown playbooks in `/playbooks`, our agent authors just 2 to 4 high-quality pages grounded strictly in real product facts, adds `FAQPage` JSON-LD, `llms.txt`, and updates `sitemap.xml`, all as a clean git diff."

### 1:45 - 2:25 | Live Preview & After Proof (`Side B`)
- **Show:** Click the **`[Raw Diff | Rendered Preview]`** toggle (or `Preview Patched Site`) to show the live patched site, then point to **Side B (`9/10` in East-West Green)** and expand the same `Q01` row.
- **Say:**
  > "We serve the patched copy at a public preview URL and re-run the exact same 10 frozen questions with the exact same `url_context` prompt and blind grader. Baseline 2/10 jumps to 9/10. We never claim rankings or traffic; we prove the site became easier for AI answers to use and cite."

### 2:25 - 2:50 | Human Approval & Extensibility
- **Show:** Click **Download Patch (.diff / .zip)** (zero auto-publishing) and mention **Schedule Weekly Check** (Gemini Managed Agent cron triggers).
- **Say:**
  > "Nothing auto-publishes. Engineers inspect the diff, download the `.diff` or `.zip` with `VERIFICATION.md`, and merge it on their terms. Contributors extend the agent simply by dropping a Markdown file into `/playbooks/`."
