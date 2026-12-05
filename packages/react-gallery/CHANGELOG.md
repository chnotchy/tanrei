# @tanrei/react-gallery

## 0.1.0-next.2

### Minor Changes

- d377f0b: The packages that hold the shipped systems other than the default are named after the gallery the documentation
  presents them in: `@tanrei/web-gallery`, `@tanrei/react-gallery` and `@tanrei/react-native-gallery`, in
  `packages/web-gallery`, `packages/react-gallery` and `packages/react-native-gallery`.
  
  What broke (no alias is kept): the packages' names, and so every specifier under them — a preset's entry
  (`@tanrei/web-gallery/<id>`, `@tanrei/react-gallery/<id>`), its stylesheets (`@tanrei/web-gallery/systems/<id>.css`),
  its manifests and its React Native values (`@tanrei/react-native-gallery/systems/<id>`). The components manifests'
  `web.import` and `react.import` name the new packages. The names they replace, ending in `-showcase`, were never
  published.
- e7e2cd3: The React entries of the presets move out of `@tanrei/react` into `@tanrei/react-gallery`, which depends on
  `@tanrei/react` at the same version and is versioned with it. Each entry exports the same wrappers as before, typed for
  its system, taken from `@tanrei/react/all`.
  
  What broke (no alias is kept): `import { … } from '@tanrei/react/m3-like'` and `'@tanrei/react/cupertino'` →
  `'@tanrei/react-gallery/m3-like'` and `'@tanrei/react-gallery/cupertino'`. The preset's stylesheet is
  `@tanrei/web-gallery/systems/<id>.css`. `@tanrei/react`, `@tanrei/react/advanced` and `@tanrei/react/all` are
  unchanged.
  
  `@tanrei/react-gallery` is new: the presets' React entries.

### Patch Changes

- Updated dependencies [e7e2cd3]
  - @tanrei/react@0.1.0-next.2
