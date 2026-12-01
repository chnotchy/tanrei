---
"@tanrei/react": minor
"@tanrei/react-showcase": minor
---

The React entries of the presets move out of `@tanrei/react` into `@tanrei/react-showcase`, which depends on
`@tanrei/react` at the same version and is versioned with it. Each entry exports the same wrappers as before, typed for
its system, taken from `@tanrei/react/all`.

What broke (no alias is kept): `import { … } from '@tanrei/react/m3-like'` and `'@tanrei/react/cupertino'` →
`'@tanrei/react-showcase/m3-like'` and `'@tanrei/react-showcase/cupertino'`. The preset's stylesheet is
`@tanrei/web-showcase/systems/<id>.css`. `@tanrei/react`, `@tanrei/react/advanced` and `@tanrei/react/all` are
unchanged.

`@tanrei/react-showcase` is new: the presets' React entries.
