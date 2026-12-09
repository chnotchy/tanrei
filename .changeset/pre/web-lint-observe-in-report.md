---
---

`@tanrei/web`'s lint has a new rule, `tanrei/observe-in-report`. A resize observer's own report must not give an
element to a resize observer, and the frame's read phase must not give it the root element. In either case the frame
cannot deliver the observation, and the browser raises "ResizeObserver loop completed with undelivered
notifications". The rule follows calls within one module, from `new ResizeObserver(…)`, `new ResizeWatch(…)`,
`readInPhase()` and the first observer's report handlers. Sites written before the rule are listed in a shrinking
allowlist. Nothing that ships changes.
