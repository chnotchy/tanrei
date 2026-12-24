---
"@tanrei/react-native": patch
---

The React Native README says where the presets' extra text styles are read from: `m3LikeSteps` and `cupertinoSteps`
are exported by `@tanrei/react-native-gallery/systems/<id>`, not by `@tanrei/react-native`. The FAB menu's spec names
the web entry and stylesheet that register it and hold its tokens, `@tanrei/web-gallery/m3-like` and
`@tanrei/web-gallery/systems/m3-like.css`.
