# Project Agent Rules (JustBuildLah)

## Package Manager & Runtime
- Always use `bun` (`bun install`, `bun run ...`, `bunx ...`, `bun.lock`) for all Node/TypeScript dependency management and script execution. Never use `npm`, `npx`, or `yarn`.
- Always use `uv` for any Python package management.
- When running Homebrew-installed tools in non-login shells, prefix with `eval "$(/opt/homebrew/bin/brew shellenv)" &&` if needed; `bun` is at `/Users/nottanjune/.bun/bin/bun`.

## Communication & Writing Style
- Respond in `caveman lite` mode: no filler words or hedging, keep articles and full sentences, professional and tight. Keep technical terms and code blocks exact.
- Never use em dashes in reports, plans, or documents. Use commas, semicolons, colons, or parentheses instead.
- Never include `Co-Authored-By:` or AI attribution in commit messages.

## Worktrees & Verification Rigor
- Never use git worktrees, temp checkouts, or extra branches. All edits happen directly in `/Users/nottanjune/Code-Projects/justbuildlah` on `main`.
- Never claim a task, build, or test passed without running the exact verification command and observing its output.
- Never push, deploy, or submit external jobs without explicit user confirmation.
