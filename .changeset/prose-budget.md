---
---

Releases nothing: `pnpm validate` holds every AGENTS.md, CLAUDE.md, CONTRIBUTING.md, IMPLEMENTATION.md and README.md, and each skill and agent under `.claude/`, to a byte budget (`packages/tools/prose-budget.json`) that only goes down — a rule becomes a check or code, not more text; `node packages/tools/src/cli.js prose-budget --lower` follows a file that shrank. The web implementation notes name the presets' entries where they now are, `@tanrei/web-showcase/<id>`.
