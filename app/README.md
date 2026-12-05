# CitePatch Frontend (`app/`)

React + Vite + Tailwind CSS v4 frontend for **CitePatch**, served directly by the Hono backend (`app/dist`) in production.

## Key UI Components
- **`LtaHeader.tsx`:** Single-row top bar with `CP1 | AI CitePatch` brand pill, URL input + **Operate** CTA, collapsible **Export** menu (Rendered Preview, `.diff`, `.zip`, Schedule Weekly Check), and icon-only **BYO Gemini API Key** toggle (`sessionStorage` only).
- **`InterchangeStrip.tsx`:** 6-stage live pipeline progress strip using crisp acronym pills:
  - `UN` Understand
  - `SB` Scoreboard
  - `F10` Freeze 10
  - `BL` Baseline
  - `PD` Patch Diff
  - `AP` After Proof
- **`LiveActivityBar.tsx`:** Real-time SSE activity monitor with elapsed timer, looping stage-specific progress indicators while waiting on Gemini calls, expandable terminal **Live Log**, and immediate error surfacing.
- **`ScoreboardPane.tsx`:** Streams site understanding summary and 20 buyer discovery queries live (`UR` Unrouted vs `CT` Cited / `MS` Miss) with expandable competitor snippets.
- **`ProofAndDiffPane.tsx`:** Side A (`BL Baseline`) vs Side B (`PT Patched`) score cards, `LK LOCKED` 10-question benchmark table, collapsible multi-file **Git Diff** accordions with `+added / -removed` stats, and live **Rendered Preview** iframe.

## Development & Tests
```bash
# Typecheck frontend
bun run typecheck:app

# Run reducer & SSE state unit tests
bunx vitest run --root app

# Build production bundle to app/dist
bun run build:app
```
