---
'@tanrei/react-native': patch
'@tanrei/flutter': patch
'@tanrei/cli': patch
---

React Native and Flutter: the FAB menu's tokens are now only in the systems that have the component. The FAB menu
lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a product that includes it from
there value it; the web stylesheets already worked this way. The generated `tanrei` and `cupertino` systems used to
carry a `fabMenu` valued from their own tokens, as though they had the component.

What broke (no alias is kept): in React Native, `TanreiComponents.fabMenu` is optional and absent from
`tanrei` and `cupertino`. In Flutter, `TanreiSystem.fabMenu` is a nullable `TanreiFabMenuTokens?`, no longer a
required constructor parameter, and null in `tanreiSystem` and `cupertinoSystem`. A product built with `tanrei build`
for `react-native` or `flutter` gets `fabMenu` only when its layer includes the component
(`{ "name": "fab-menu", "from": "m3-like" }`). The SwiftUI and Compose outputs are unchanged.
