---
---

`pnpm generate` now runs the token generator every time instead of replaying it from turbo's cache: the generator writes
only outside its own package (`design/`, `tokens/generated/`, the platforms' `generated/` trees), so a cache hit restored
none of those files and a deleted or stale one stayed that way. No package changes.
