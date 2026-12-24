---
---

`scripts/ci-like.sh --docs` (`pnpm --filter @tanrei/docs test:ci-like`) runs the docs site's browser tests as a docs browser job of CI runs them: in a container on the Playwright image CI pins, as the runner's user, on a runner's CPU budget, with the site built there. The web run is unchanged. Nothing changes in any package.
