---
"@tanrei/web-gallery": minor
"@tanrei/react-gallery": minor
"@tanrei/react-native-gallery": minor
---

The packages that hold the shipped systems other than the default are named after the gallery the documentation
presents them in: `@tanrei/web-gallery`, `@tanrei/react-gallery` and `@tanrei/react-native-gallery`, in
`packages/web-gallery`, `packages/react-gallery` and `packages/react-native-gallery`.

What broke (no alias is kept): the packages' names, and so every specifier under them — a preset's entry
(`@tanrei/web-gallery/<id>`, `@tanrei/react-gallery/<id>`), its stylesheets (`@tanrei/web-gallery/systems/<id>.css`),
its manifests and its React Native values (`@tanrei/react-native-gallery/systems/<id>`). The components manifests'
`web.import` and `react.import` name the new packages. The names they replace, ending in `-showcase`, were never
published.
