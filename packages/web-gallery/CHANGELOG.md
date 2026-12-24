# @tanrei/web-gallery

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
- eda9a30: The presets other than the default system move out of `@tanrei/web` into a package of their own,
  `@tanrei/web-gallery`, which depends on `@tanrei/web` at the same version and is versioned with it. A product on the
  default system no longer installs the presets' stylesheets (about 3.3 MB of CSS); a product on a preset installs one
  package and imports one entry.
  
  What broke (no alias is kept):
  
  - `import '@tanrei/web/m3-like'` and `import '@tanrei/web/cupertino'` → `import '@tanrei/web-gallery/m3-like'` and
    `import '@tanrei/web-gallery/cupertino'`.
  - `@tanrei/web/systems/<id>.css` (`m3-like`, `cupertino`, and the root `core`) → `@tanrei/web-gallery/systems/<id>.css`,
    with any `systems/<id>.<sheet>.css` written for a system that moves a width.
  - `@tanrei/web/systems/<id>.components.json`, `@tanrei/web/systems/<id>.theme-color.json` and
    `@tanrei/web/custom-elements/<id>.json` of a preset → the same paths under `@tanrei/web-gallery`. The default
    system's (`systems/tanrei.components.json`, `systems/tanrei.theme-color.json`, `custom-elements/tanrei.json`) stay
    in `@tanrei/web`.
  - The components manifests name the new entries: a preset's components are imported from
    `@tanrei/web-gallery/<id>` (`web.import`). Their own modules (`@tanrei/web/components/<name>`) and
    `@tanrei/web/all` stay in `@tanrei/web`.
  
  `@tanrei/web-gallery` is new: the presets' stylesheets, entries, components manifests, theme colors and elements'
  manifests.

### Patch Changes

- Updated dependencies [9b20cd1]
- Updated dependencies [e0b9554]
- Updated dependencies [268f02c]
- Updated dependencies [1e60db4]
- Updated dependencies [75c3f53]
- Updated dependencies [7c0b122]
- Updated dependencies [c358743]
- Updated dependencies [43c6b8a]
- Updated dependencies [0e7ed9a]
- Updated dependencies [eb9323a]
- Updated dependencies [d6b1733]
- Updated dependencies [4311826]
- Updated dependencies [9fd9242]
- Updated dependencies [636b3fb]
- Updated dependencies [32312a3]
- Updated dependencies [b733777]
- Updated dependencies [4db4313]
- Updated dependencies [c7df6dd]
- Updated dependencies [71a409d]
- Updated dependencies [e54b4dd]
- Updated dependencies [10fd213]
- Updated dependencies [4756a5e]
- Updated dependencies [2d7342a]
- Updated dependencies [64355e8]
- Updated dependencies [db7d086]
- Updated dependencies [b07083b]
- Updated dependencies [8fc6fa9]
- Updated dependencies [73730ac]
- Updated dependencies [309cae9]
- Updated dependencies [115ca36]
- Updated dependencies [045ed1d]
- Updated dependencies [4dad5af]
- Updated dependencies [43c8429]
- Updated dependencies [0906377]
- Updated dependencies [f019352]
- Updated dependencies [d0d34a7]
- Updated dependencies [4fa9a8f]
- Updated dependencies [de513dd]
- Updated dependencies [820a9f2]
- Updated dependencies [834d09e]
- Updated dependencies [123b7bc]
- Updated dependencies [137afb1]
- Updated dependencies [ecf0a0b]
- Updated dependencies [067870f]
- Updated dependencies [f4a1970]
- Updated dependencies [844486d]
- Updated dependencies [a624c38]
- Updated dependencies [85fc170]
- Updated dependencies [0ff732c]
- Updated dependencies [1495827]
- Updated dependencies [9a37001]
- Updated dependencies [5612b2c]
- Updated dependencies [8a94169]
- Updated dependencies [e7bbd78]
- Updated dependencies [5b8528c]
- Updated dependencies [69180a9]
- Updated dependencies [59cfdb6]
- Updated dependencies [23d2e80]
- Updated dependencies [851428c]
- Updated dependencies [3ea4f59]
- Updated dependencies [e191156]
- Updated dependencies [a2ea1de]
- Updated dependencies [3dab194]
- Updated dependencies [f183862]
- Updated dependencies [ba3ea48]
- Updated dependencies [27e06b9]
- Updated dependencies [ccf5036]
- Updated dependencies [a099b20]
- Updated dependencies [6563c73]
- Updated dependencies [eda9a30]
- Updated dependencies [97e28b8]
- Updated dependencies [b51dd1a]
- Updated dependencies [1aa2d5c]
- Updated dependencies [32769b0]
- Updated dependencies [067b81b]
- Updated dependencies [7e94421]
- Updated dependencies [9e747ac]
- Updated dependencies [7cf4e33]
- Updated dependencies [7600541]
- Updated dependencies [1bf3881]
- Updated dependencies [8fb29c4]
- Updated dependencies [5d9df72]
- Updated dependencies [dba5eb3]
- Updated dependencies [bfbce2e]
- Updated dependencies [36cd601]
- Updated dependencies [9e3f5ed]
- Updated dependencies [91488f2]
- Updated dependencies [91d60f6]
- Updated dependencies [27776d8]
  - @tanrei/web@0.1.0-next.2
