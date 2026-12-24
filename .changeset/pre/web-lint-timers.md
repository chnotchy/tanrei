---
---

Nothing ships: a second lint rule for the web components' source (`pnpm --filter @tanrei/web lint`, run by
`pnpm validate` and by CI's validate job) refuses a timer, a frame callback or a microtask a component starts itself
(`setTimeout`, `setInterval`, `requestAnimationFrame`, `requestIdleCallback`, `queueMicrotask`), and names the
primitive that owns the moment it waits for. The sites written before the rule are listed, and the list only shrinks.
The lint now runs over all of `src/`, and three checks that were regular expressions over the source are rules read
from the syntax: `focus()` written once in the base element, every element extending the base, and every walk up the
flat tree taking `flatParent()`.
