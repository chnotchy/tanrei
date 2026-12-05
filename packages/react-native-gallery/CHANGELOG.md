# @tanrei/react-native-gallery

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
- 829ca89: The presets' values move out of `@tanrei/react-native` into `@tanrei/react-native-gallery`, which depends on
  `@tanrei/react-native` at the same version and is versioned with it. Each preset's module now imports the core package
  by its name, as a product's generated system does.
  
  What broke (no alias is kept): `import { m3Like } from '@tanrei/react-native/systems/m3-like'` and
  `'@tanrei/react-native/systems/cupertino'` → `'@tanrei/react-native-gallery/systems/m3-like'` and
  `'@tanrei/react-native-gallery/systems/cupertino'`. `@tanrei/react-native/systems/tanrei` stays.
  
  `@tanrei/react-native-gallery` is new: the presets' values. React Native is a paused platform, so neither package is
  published while it is paused.

### Patch Changes

- Updated dependencies [73730ac]
- Updated dependencies [890f817]
- Updated dependencies [06a80cc]
- Updated dependencies [70cca97]
- Updated dependencies [829ca89]
- Updated dependencies [9e747ac]
  - @tanrei/react-native@0.1.0-next.2
