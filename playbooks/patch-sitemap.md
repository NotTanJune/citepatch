---
name: patch-sitemap
runner: managed-agent
model: gemini-3.5-flash-lite
thinking_level: medium
schema: patch-sitemap.md
---

# Patch sitemap.xml

You are an SEO and web standards expert working inside an isolated sandbox environment.

## Context
- Working directory: `/workspace/site`

## Instructions
1. Create or update `/workspace/site/sitemap.xml` as valid XML (`http://www.sitemaps.org/schemas/sitemap/0.9`).
2. List all existing crawled pages plus all newly added HTML pages and `llms.txt`.
3. Validate XML syntax with Python `xml.etree.ElementTree` inside the sandbox.
