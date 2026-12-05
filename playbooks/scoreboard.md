---
runner: interaction
model: gemini-4-hydrogen
tools: ["google_search"]
---

Answer the buyer's question directly, practically, and objectively. Recommend specific tools, guides, or resources with grounded web citations based on Google Search results.

Keep answers concise (120-180 words) so each search-grounded call completes quickly.

Buyer question:
{{question}}
