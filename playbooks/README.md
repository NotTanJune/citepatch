# CitePatch Playbooks

All audit, grading, and patching logic in **CitePatch** is driven by plain Markdown playbooks with YAML frontmatter in `/playbooks/`. Anyone can inspect, tune, or extend the agent without modifying TypeScript code.

## Included Playbooks (9)

| Playbook | Stage | Model | Purpose |
| --- | --- | --- | --- |
| `understand.md` | `UN` Understand | `gemini-3.5-flash-lite` | Extracts product claims, target buyers, capabilities, and missing topic clusters strictly from crawled HTML |
| `buyer-questions.md` | `SB` Scoreboard | `gemini-3.5-flash-lite` | Generates 20 unbranded buyer discovery queries |
| `scoreboard.md` | `SB` Scoreboard | `gemini-3.5-flash-lite` | Answers each buyer query and records domain citations vs competitors |
| `freeze-tests.md` | `F10` Freeze 10 | `gemini-3.5-flash-lite` | Selects 10 high-signal benchmark questions and derives factual expected answers from crawled site truth |
| `grade.md` | `BL` / `AP` Grading | `gemini-3.5-flash-lite` | Impartially grades `url_context` answers (`{ correct, reason }`) against frozen expected answers |
| `patch-pages.md` | `PD` Patch Diff | `gemini-3.5-flash-lite` | Authors 2 to 4 grounded HTML guide pages for missing topic clusters |
| `patch-schema.md` | `PD` Patch Diff | `gemini-3.5-flash-lite` | Generates `SoftwareApplication` + `FAQPage` JSON-LD and guide navigation links |
| `patch-llms-txt.md` | `PD` Patch Diff | `gemini-3.5-flash-lite` | Authors a machine-readable `llms.txt` capability and resource index |
| `patch-sitemap.md` | `PD` Patch Diff | `gemini-3.5-flash-lite` | Updates `sitemap.xml` with newly generated guide routes |

## Frontmatter Format
Each playbook defines its runtime metadata at the top:
```yaml
---
name: understand
runner: interaction
model: gemini-3.5-flash-lite
thinking_level: low
schema: understand
output_artifact: understand.json
---
```

Template variables (such as `{{input_json}}`, `{{understand_json}}`, `{{question}}`) are interpolated automatically by `src/runner/playbook-runner.ts` and validated against strict JSON Schemas in `src/runner/schemas.ts`.
