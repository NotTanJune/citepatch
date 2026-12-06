# Contributing to CitePatch

Thanks for your interest in contributing to CitePatch. Bug fixes, new Markdown playbooks, grader improvements, and UI polish are all welcome.

## Development Setup

CitePatch uses [Bun](https://bun.sh/) for dependency management and script execution.

```bash
git clone https://github.com/NotTanJune/citepatch.git
cd citepatch
bun install
cp .env.example .env
```

Add a free-tier `GEMINI_API_KEY` from Google AI Studio to `.env`, then run the dev server:

```bash
bun run dev
```

## Contributing a New Playbook

All audit, grading, and patch-generation steps live as Markdown files with YAML frontmatter in [`playbooks/`](playbooks/). You can tune prompts, change models, or add a new playbook without touching application TypeScript:

1. Create or edit a `.md` file in `playbooks/` with valid frontmatter (`name`, `runner`, `model`, `thinking_level`, `schema`).
2. Register any new output schema in `src/runner/schemas.ts`.
3. Add or update unit tests in `src/runner/playbook-runner.test.ts`.

## Before Opening a Pull Request

Run the full typecheck, unit test suite, and production build locally:

```bash
bun run typecheck
bun run typecheck:app
bunx vitest run --root app
bun run build
bun run test
```

## Pull Request Guidelines

- Branch from `main` and open a focused pull request with a clear summary of what changed and how you verified it.
- Keep commits clean and scoped to one logical change.
- Never commit `.env` files, API keys, or generated files under `runs/`.
- All contributions are licensed under the [MIT License](LICENSE).
