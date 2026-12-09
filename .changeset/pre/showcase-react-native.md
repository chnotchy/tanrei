---
"@tanrei/react-native": minor
"@tanrei/react-native-gallery": minor
---

The presets' values move out of `@tanrei/react-native` into `@tanrei/react-native-gallery`, which depends on
`@tanrei/react-native` at the same version and is versioned with it. Each preset's module now imports the core package
by its name, as a product's generated system does.

What broke (no alias is kept): `import { m3Like } from '@tanrei/react-native/systems/m3-like'` and
`'@tanrei/react-native/systems/cupertino'` → `'@tanrei/react-native-gallery/systems/m3-like'` and
`'@tanrei/react-native-gallery/systems/cupertino'`. `@tanrei/react-native/systems/tanrei` stays.

`@tanrei/react-native-gallery` is new: the presets' values. React Native is a paused platform, so neither package is
published while it is paused.
