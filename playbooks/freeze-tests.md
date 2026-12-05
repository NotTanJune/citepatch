---
name: freeze-tests
runner: interaction
model: gemini-3.5-flash-lite
thinking_level: low
schema: freeze-tests
output_artifact: frozen-tests.json
---

# Freeze Buyer Test Questions

You are an expert product evaluation lead. Your task is to select exactly 10 buyer test questions from the provided scoreboard questionnaire (`scoreboard_json`), ensuring they test core product capabilities, pricing, integrations, and operational details.

## Inputs
- Site understanding:
{{understand_json}}
- Crawl summary:
{{crawl_summary_json}}
- Scoreboard results:
{{scoreboard_json}}

## Instructions
1. Review the site understanding, crawl summary, and scoreboard results above.
2. Select **exactly 10 buyer questions** drawn from the scoreboard. Prioritize questions where the site was NOT cited on the initial scoreboard, plus 1–2 baseline questions the site already answers so baseline performance lands realistically around 1/10 to 3/10.
3. Write a concise factual `expectedAnswer` for each question strictly derived from `understand_json` and crawled site truth. Never invent pricing, SLAs, integrations, or features not present in the crawled facts.
4. Output strict JSON matching the `freeze-tests` schema with an array of 10 items: `{ id, question, expectedAnswer }`.
