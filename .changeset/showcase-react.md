---
"@tanrei/react": minor
"@tanrei/react-gallery": minor
---

The React entries of the presets move out of `@tanrei/react` into `@tanrei/react-gallery`, which depends on
`@tanrei/react` at the same version and is versioned with it. Each entry exports the same wrappers as before, typed for
its system, taken from `@tanrei/react/all`.

What broke (no alias is kept): `import { … } from '@tanrei/react/m3-like'` and `'@tanrei/react/cupertino'` →
`'@tanrei/react-gallery/m3-like'` and `'@tanrei/react-gallery/cupertino'`. The preset's stylesheet is
`@tanrei/web-gallery/systems/<id>.css`. `@tanrei/react`, `@tanrei/react/advanced` and `@tanrei/react/all` are
unchanged.

`@tanrei/react-gallery` is new: the presets' React entries.
