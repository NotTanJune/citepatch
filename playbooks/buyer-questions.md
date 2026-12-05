---
name: buyer-questions
runner: interaction
model: gemini-3.5-flash-lite
thinking_level: minimal
schema: buyer-questions
output_artifact: questions.json
---

Generate 20 realistic non-branded search and AI queries that a professional buyer types before knowing this specific product or brand name.

Spanning across:
- ~6 role/use-case specific queries (specific job roles, templates, or workflows the product's core engine supports)
- ~6 category/best-tool queries ("best AI [category] tool for [persona]")
- ~4 how-to / rubric / problem queries
- ~4 workflow-specific capability queries

Rules:
- NEVER mention the product name, domain, or company name in any of the 20 questions (must be pure discovery/category queries).
- Keep questions concise, 4-11 words long like real human queries.
- Return output strictly conforming to the requested schema format (`questions.json`).

Context from site understanding:
{{understand_json}}
