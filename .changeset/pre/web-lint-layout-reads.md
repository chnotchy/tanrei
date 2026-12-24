---
---

Nothing ships: a lint rule for the web components' source (`pnpm --filter @tanrei/web lint`, run by `pnpm validate`
and by CI's validate job) refuses a size or a position a component reads itself, and the primitive it points to
(`LaidOut`, `readLayout`) reads one only once the element is laid out. The reads made before the rule are listed, and
the list only shrinks.
