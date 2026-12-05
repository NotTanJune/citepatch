# Plan 006: Build `/impeccable` frontend workspace (`LTA MRT Interchange & Cap-Pill System`) and run finish review

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat de49f31..HEAD -- app/ DESIGN.md .impeccable/design.json .impeccable/surfaces/app-src-app-tsx.md package.json`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: L
- **Risk**: LOW
- **Depends on**: `plans/003-streaming-scoreboard-and-sse-api.md`, `plans/005-preview-server-after-proof-and-export.md`
- **Category**: direction
- **Planned at**: commit `de49f31`, 2026-12-05

## Why this matters

Judges score the live stage run, and the streaming scoreboard + before/after proof + git diff viewer is the entire visible experience. Using `/impeccable`'s confirmed **Singapore LTA MRT Interchange & Cap-Pill System** (`Operate` mode, code-led) gives the product unmistakable Singaporean craft—turning an 8-stage verification pipeline into crisp LTA station cap-pills (`NS` Red uncited → `EW` Green cited, `CC` Amber sealed 10-question lock) while maintaining fast, dense developer-tool scanability.

## Current state

- Confirmed `/impeccable` surface brief lives at `.impeccable/surfaces/app-src-app-tsx.md` (committed at `de49f31`), and the user-approved 1440×900 HTML composition sketch lives at `.impeccable/mocks/decision/sg-mrt-assigned.html`.
- Backend Hono API (Plans 003 & 005) provides:
  - `GET /api/health`
  - `GET /api/runs` & `GET /api/runs/:id`
  - `POST /api/runs` (`{ url }`, optional `x-gemini-api-key` header)
  - `GET /api/runs/:id/events` (SSE stream emitting `stage.update`, `understand.ready`, `scoreboard.row`, `tests.frozen`, `baseline.row`, `patch.ready`, `preview.ready`, `after.row`, `run.completed`, `run.error`)
  - `GET /preview/:runId/*`, `GET /api/runs/:id/download.diff`, `GET /api/runs/:id/download.zip`.
- `app/` does not exist yet.

## Suggested executor toolkit

- **MANDATORY before writing any UI file:** Read `/Users/nottanjune/.agents/skills/impeccable/SKILL.md`, `/Users/nottanjune/.agents/skills/impeccable/reference/new-work.md` (sections 6–7), `/Users/nottanjune/.agents/skills/impeccable/reference/operate.md`, `/Users/nottanjune/.agents/skills/impeccable/reference/craft-floor.md`, and `.impeccable/surfaces/app-src-app-tsx.md`.
- **CRITICAL SECURITY / IMPECCABLE BAN (`new-work.md` §5):** NEVER copy the direction contract prose, `THESIS:`, `OWN-WORLD:`, `seed:b97e0e516bac4d49`, or meta-design labels into any `app/` source file, HTML comment, JSX, CSS comment, `data-*` attribute, or client bundle!

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install UI deps | `bun install` | exit 0 |
| Build UI | `bun run build:app` | exit 0, emits `app/dist/` |
| Typecheck all | `bun run typecheck && bun run typecheck:app` | exit 0, 0 errors |
| Unit tests | `bun run test` | exit 0 |
| Impeccable first-viewport check | `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable first-viewport http://127.0.0.1:8080 --thesis "[data-region='interchange-workspace']" --action "[data-action='primary-cta']" --capture .impeccable/review` | writes `.impeccable/review/desktop.png` & `mobile.png`, passes checks |
| Impeccable slop detector | `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable detect --json app/` | 0 unaddressed material violations |

*(Note: run `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable ...` outside the sandbox (`BypassSandbox: true`) when invoking the binary or binding ports.)*

## Scope

**In scope**:
- `package.json` (modify — add `react`, `react-dom`, `lucide-react`, `@vitejs/plugin-react`, `vite`, `@tailwindcss/vite`, `tailwindcss`, `@fontsource/public-sans`, `@fontsource/chivo-mono`, and scripts `"dev:app"`, `"build:app"`, `"typecheck:app"`)
- `vite.config.ts` (create — root `app`, proxy `/api` & `/preview` to `http://127.0.0.1:8080` in dev, build output `app/dist`)
- `app/tsconfig.json` (create)
- `app/index.html` (create)
- `app/src/main.tsx` (create)
- `app/src/index.css` (create — Tailwind v4 + LTA MRT Interchange CSS custom properties + browser-surface theming)
- `app/src/App.tsx` (create)
- `app/src/components/LtaHeader.tsx` (create — top asphalt bar, URL paste form, cached-run switcher, inline collapsible BYO Gemini key bar, Preview & Download CTAs)
- `app/src/components/InterchangeStrip.tsx` (create — 6-stop MRT station cap-pill progress bar with animated track segments)
- `app/src/components/ScoreboardPane.tsx` (create — live SSE-streaming 20-row buyer query table, rival tally chips, `[NS|MISS]` / `[EW|CITED]` cap-pills, site-understanding drawer)
- `app/src/components/ProofAndDiffPane.tsx` (create — Side-A `2/10` vs Side-B `9/10` monumental proof cards, Circle-Amber `CC` Frozen-10 Interchange table with expandable per-question grader reasons, multi-file Git Diff + `[Raw Diff | Rendered Preview]` toggle)
- `app/src/components/CapPill.tsx` (create — reusable Singapore MRT two-part rounded station badge component)
- `app/src/hooks/useRunStream.ts` (create — `EventSource` hook managing live run + cached run loading)
- `DESIGN.md` & `.impeccable/design.json` (created at Step 5 via `impeccable-documenter` / `document.md`)

**Out of scope**:
- Modifying `/playbooks/*` or backend grading/crawling logic (`src/crawler`, `src/runner`, `src/pipeline`).

## Git workflow

- Work directly on `main` in the repo working tree.
- Commit logical steps (`feat(ui): ...`, `docs(design): ...`). Do NOT push.

## Steps

### Step 1: Configure Vite + React 19 + Tailwind CSS v4 + self-hosted fonts

1. Add frontend packages in `package.json`: `react` (`^19.0.0`), `react-dom` (`^19.0.0`), `lucide-react` (`^0.475.0`), and devDependencies `vite` (`^6.2.0`), `@vitejs/plugin-react` (`^4.3.4`), `tailwindcss` (`^4.0.9`), `@tailwindcss/vite` (`^4.0.9`), `@types/react`, `@types/react-dom`, plus `@fontsource/public-sans` and `@fontsource/chivo-mono` (or fetch via `impeccable font-fetch` into `app/public/fonts/` so fonts are 100% self-hosted with zero Google CDN dependency!).
2. Configure `vite.config.ts` (`root: "app"`, `build.outDir: "dist"`, `/api` and `/preview` proxied to `http://127.0.0.1:8080`). Ensure `src/server/app.ts` serves `app/dist` static files + SPA fallback in production (`NODE_ENV=production` or when `app/dist/index.html` exists).
3. Author `app/src/index.css` implementing the exact committed **LTA MRT Interchange** token system:
   - Ground: `--surface-concourse: #F7F8FA`, card surface `--surface-card: #FFFFFF`, secondary tint `--surface-subtle: #F1F4F8`, border `--border-hairline: #DCE1E9`.
   - Shell: `--lta-asphalt: #181D24`, cap-pill label half `--lta-pill-dark: #2A313C`, primary ink `--ink-primary: #181D24`, secondary ink `--ink-muted: #4A5568` (verify ≥ 4.5:1 contrast on `#FFFFFF` and `#F7F8FA`!).
   - MRT semantic lines:
     - `--mrt-ns-red: #D42E12` (uncited / failed baseline; tint `#FEF2F0`)
     - `--mrt-ew-green: #009645` (verified cited / passed after; tint `#ECFDF3`, dark text `#006830`)
     - `--mrt-cc-amber: #FA9E0D` (sealed Frozen-10 lock; dark text `#181D24`)
     - `--mrt-dt-blue: #005EC4` (primary interactive CTA; hover `#004B9E`)
     - `--mrt-te-brown: #9D5B25` (patch file stage)
   - **Mandatory `craft-floor.md` browser surfaces:** custom `::selection` (`background: #005EC4; color: #FFFFFF`), `caret-color: #005EC4`, custom thin scrollbars (`#CBD5E1` thumb on `#F7F8FA`), crisp `2px solid #005EC4` `:focus-visible` ring with `2px` offset, `text-underline-offset: 3px`, and `.tabular-nums { font-variant-numeric: tabular-nums; }` on all counters, ranks, scores, and timestamps!
   - **Mandatory `craft-floor.md` guardrails:**
     - Fixed `rem` scale (`0.75rem`, `0.8125rem`, `0.875rem`, `1rem`, `1.25rem`, `1.375rem`, `2.625rem` monumental score) — NO fluid `clamp()` headings (`operate.md` rule!).
     - NO kickers/eyebrows above `<h1>`/`<h2>`/`<h3>` (`craft-floor.md` absolute ban!). Let headings carry their own weight, or pair a `CapPill` inline *beside* a heading on the same flex baseline—never stacked above as a small-caps eyebrow!
     - NO one-sided borders (`border-left: 3px solid`) on rounded containers (`craft-floor.md` ban!). Use full `1px` borders + subtle tint, and inside the unrounded git diff table use a dedicated `28px` `+` / `-` gutter column!
     - NO unicode icon substitutes (`✓`, `↗`, `🔒`, `●`); use `lucide-react` icons (`Check`, `ExternalLink`, `Lock`, `Download`, `KeyRound`, `Play`, `FileDiff`, `Eye`, `AlertCircle`) at consistent `16px` / `1.75` stroke weight!
     - NO modals (`operate.md` & `craft-floor.md` rule): clicking `BYO Gemini Key` expands an inline bar directly under the asphalt header where the user pastes their key into `sessionStorage` (never `localStorage` long-term, clearable in one click).

**Verify**: `bun run typecheck:app` → exits 0.

### Step 2: Implement `useRunStream.ts`, `LtaHeader.tsx`, `InterchangeStrip.tsx`, and `CapPill.tsx`

1. `CapPill.tsx`: renders the signature two-part rounded Singapore MRT station pill (`inline-flex rounded-full overflow-hidden border font-bold text-[11px] tracking-[0.02em] tabular-nums`), taking `line="NS" | "EW" | "CC" | "DT" | "TE"`, `code` (e.g. `"NS2"`, `"EW"`, `"Q01"`), and `label` (e.g. `"MISS"`, `"CITED"`, `"LOCKED"`).
2. `LtaHeader.tsx`:
   - Matches `.impeccable/mocks/decision/sg-mrt-assigned.html`: dark asphalt `#181D24` top bar with `4px solid #009645` bottom border.
   - Left: `[JB|SG]` `CapPill`, bold product title, and the **single-field URL form** (`placeholder="Paste any product URL — e.g. everyround.live"`, zero extra questions asked, Enter or `Run Check` starts `POST /api/runs`), plus a compact dropdown/pill to load any saved run (such as the pre-cached `everyround.live` run for instant stage-demo opening!).
   - Right: `BYO Gemini Key` toggle button (shows `Server Key Ready` or `Custom Key Active`), `Preview Patched Site` anchor (enabled as soon as `previewUrl` lands), and primary Downtown-Blue (`#005EC4`) `Download Patch (.zip)` + `.diff` split button (`data-action="primary-cta"`).
3. `InterchangeStrip.tsx`:
   - Horizontal 6-station MRT progress bar (`JB1 Understand`, `NS2 Scoreboard`, `CC3 Freeze 10`, `NS4 Baseline`, `TE5 Patch Diff`, `EW6 After Proof`) connected by `3px` track lines that transition from `#CBD5E1` to `#009645` (`180ms cubic-bezier(0.16, 1, 0.3, 1)`, instant under `prefers-reduced-motion: reduce`), displaying live metrics (`14p`, `2/20 Cited`, `Sealed`, `2/10`, `+4 Files`, `9/10 Verified`) as each stage streams in.

**Verify**: `bun run typecheck:app` → exits 0.

### Step 3: Implement `ScoreboardPane.tsx` and `ProofAndDiffPane.tsx` across all states

Build both main columns of `App.tsx` (`data-region="interchange-workspace"`) with complete empty/first-run, skeleton-loading, streaming, completed, and error states:
1. **First-run / Empty state (when no URL is running and user hasn't selected a cached run):**
   - Teaches the interface immediately (`operate.md` rule: *"Empty states that teach the interface, not 'nothing here'"*): prominent URL bar focused at top + one-click `"Load cached everyround.live run"` or `"Run live on everyround.live"` chips, showing the 6-station MRT route awaiting dispatch.
2. **`ScoreboardPane.tsx` (Left column — `590px` on desktop, full width stacked on `< 1100px`):**
   - Collapsible 2-line **Product Summary** banner once `understand.ready` arrives (`productName`, `oneLiner`, crawled page count).
   - **Live Search Scoreboard** header with `CapPill` tally (`[NS | 18 UNROUTED]` vs `[EW | 2 CITED]`).
   - Streams rows live as `scoreboard.row` SSE events arrive (with subtle `160ms` row entrance and skeleton rows for pending slots `completed + 1 .. total`), displaying:
     - Buyer Question,
     - Rival Citation Chips with live frequency counts across the run (`tryexponent.com ×9`, clickable to view full URLs & Gemini's answer snippet inline!),
     - Status `CapPill` (`[NS|MISS]` or `[EW|CITED #1]`).
3. **`ProofAndDiffPane.tsx` (Right column):**
   - **Side-A / Side-B Monumental Proof Cards:** Side A (`[SIDE A | BASELINE]`, `#D42E12` `42px` `Chivo Mono` `2/10`, *"Current site via URL Context"*) paired beside Side B (`[SIDE B | PATCHED]`, `#009645` `42px` `9/10` on `#F2FBF6` emerald-tinted card, *"Easier for AI answers to use & cite"* — exact honest claim from brief!). Shows live incrementing numerator (`0/10` → `9/10`) while `baseline.row` and `after.row` stream!
   - **Interchange Proof — Frozen 10 Held-Out Set:** Displays the Circle-Amber `[CC | LOCKED <HH:mm:ss SGT>]` seal + short SHA-256 badge **the moment Step 4 (`tests.frozen`) finishes—visibly BEFORE patching begins!** Each row shows `[Q01 | PASS]` (or struck-through baseline failure beside passing after-state), the frozen buyer question, which patch file fixed it, and expands inline on click to reveal `expectedAnswer`, Baseline Gemini answer + grader 1-line reason, and After Gemini answer + grader 1-line reason!
   - **Multi-File Git Diff & Live Preview Toggle:** File selector tabs (`roles/product-manager.html`, `llms.txt`, `index.html`, `sitemap.xml`), binary `[Raw Diff | Rendered Preview]` switch (switching cleanly between syntax-colored git diff with dedicated `+/-` gutter columns and an embedded `<iframe src="/preview/...">` preview of the patched page!), plus `Download .diff` and `Download .zip` actions.

**Verify**: `bun run build:app && bun run typecheck && bun run typecheck:app` → exits 0.

### Step 4: Run `/impeccable` visual inspection, detector, finish reviewer, and `DESIGN.md` documenter

Follow `/Users/nottanjune/.agents/skills/impeccable/reference/new-work.md` Section 7 **without skipping any gate**:
1. Start the Hono + built `app/dist` server on port `8080` (seeded with a complete fixture/real run so both the resting empty state AND the populated `everyround.live` workspace state can be inspected).
2. Run `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable first-viewport http://127.0.0.1:8080 --thesis "[data-region='interchange-workspace']" --action "[data-action='primary-cta']" --capture .impeccable/review` (unsandboxed so headless browser can connect to `127.0.0.1:8080`). Open `.impeccable/review/desktop.png` and `.impeccable/review/mobile.png` with `read_file` to verify zero clipping, zero blank regions, ≥ 4.5:1 contrast, and responsive stacking on mobile.
3. Run `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable detect --json app/` and fix every mechanical finding in one batch.
4. Run the finish review against `.impeccable/surfaces/app-src-app-tsx.md` and `.impeccable/mocks/decision/sg-mrt-assigned.html` (spawn a fresh subagent with zero conversation history using `/Users/nottanjune/.agents/skills/impeccable/reference/degraded/finish-reviewer.md` if `impeccable-finish-reviewer` is not a named runtime subagent, passing `.impeccable/review/desktop.png`, `mobile.png`, the direction contract, and `craft-floor.md`), resolve any material `fix` items, and recapture once.
5. Produce token-bearing `DESIGN.md` and `.impeccable/design.json` from the built world following `/Users/nottanjune/.agents/skills/impeccable/reference/document.md` (and `degraded/documenter.md` if needed) so the surface brief's `FINISH` line is 100% discharged!

**Verify**: `test -f DESIGN.md && test -f .impeccable/design.json && bun run build:app` → exits 0.

## Test plan

- Add `app/src/hooks/useRunStream.test.ts` (or `src/server/ui-smoke.test.ts` in Vitest) testing state reducer transitions across the full `RunEvent` sequence (`understand.ready` → `scoreboard.row` × 20 → `tests.frozen` → `baseline.row` → `patch.ready` → `preview.ready` → `after.row` → `run.completed`) so out-of-order rows, rival tallies, and score numerators never miscount.
- Visual verification via `impeccable first-viewport` (`desktop.png` + `mobile.png`) and `impeccable detect --json app/`.

## Done criteria

- [ ] `bun run typecheck && bun run typecheck:app` exits 0
- [ ] `bun run build:app` exits 0 and `GET /` on the Hono server returns the built HTML app
- [ ] `bun run test` exits 0 including `RunEvent` reducer tests
- [ ] `grep -rnE "THESIS:|OWN-WORLD:|seed:b97e0e516bac4d49" app/` returns NO matches (contract metadata never leaked to client source)
- [ ] `/Users/nottanjune/.agents/skills/impeccable/scripts/impeccable detect --json app/` reports 0 material violations
- [ ] `DESIGN.md` and `.impeccable/design.json` exist and match the built tokens
- [ ] `plans/README.md` status row for Plan 006 updated

## STOP conditions

- If `impeccable first-viewport` or finish review returns `disposition: rebuild`, follow `new-work.md` §7 (rebuild the flagged region once; consult the operator before any second rebuild).
- Never claim rankings, traffic, or revenue lift anywhere in UI copy (`PRODUCT.md` & handout rule: claim ONLY *"the site became easier for AI answers to use and cite"*).

## Maintenance notes

- Keep `CapPill` as the single shared component for MRT station/state badges so line colors (`NS`, `EW`, `CC`, `DT`, `TE`) stay accessible and consistent across future screens.
