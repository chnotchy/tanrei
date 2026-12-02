---
---

Releases nothing: the development-only `ws` and `terser` are raised past their advisories — `ws` 7.5.13 → 7.5.14 and
8.21.0 → 8.23.1 (memory exhaustion through automatic pong replies), `terser` 5.51.2 → 5.51.4 (`sourcesContent` leak).
They reach only the React Native tooling (Metro), the docs site's build (Vite) and its deploy tool (wrangler's
miniflare); no published package depends on them.
