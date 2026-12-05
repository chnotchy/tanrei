---
'@tanrei/swiftui': patch
'@tanrei/compose': patch
'@tanrei/cli': patch
---

SwiftUI and Compose: the FAB menu's tokens are now only in the systems that have the component, as on the web, React
Native and Flutter. The FAB menu lives in the `m3-like` layer, so only `m3-like`, a system that descends from it and a
product that includes it from there value it. The generated `tanrei` and `cupertino` systems used to carry a `fabMenu`
valued from their own tokens, as though they had the component.

What broke (no alias is kept): in SwiftUI, `TanreiSystem.fabMenu` is a `TanreiFabMenuTokens?` whose initializer label
defaults to `nil`, and it is `nil` in `.tanrei` and `.cupertino`. In Compose, `TanreiSystem.fabMenu` is a nullable
`TanreiFabMenuTokens?` defaulting to `null`, and null in `TanreiSystem.Tanrei` and `TanreiSystem.Cupertino`. Code that
reads `fabMenu` from the system must unwrap it. A product built with `tanrei build` for `swiftui` or `compose` gets
`fabMenu` only when its layer includes the component (`{ "name": "fab-menu", "from": "m3-like" }`).
