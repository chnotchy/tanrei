---
---

Docs app tests: `test:node` first checks that every workspace package the docs app loads is built, and where one is
not (in a fresh checkout, the web package and its gallery) it stops with one line naming the packages and
`pnpm --filter "@tanrei/docs^..." build`, instead of failing in a test file with ERR_MODULE_NOT_FOUND. Nothing changes
in any package.
