---
'@tanrei/swiftui': minor
---

SwiftUI: the retired floating action button and extended floating action button are removed. The specs replaced
both with the main action button, and their component tokens no longer exist, so the SwiftUI package named token
types the token build no longer emits.

What broke (no alias is kept): `TanreiFloatingActionButton` and `TanreiExtendedFloatingActionButton` are gone, with
`TanreiFabSize`, `TanreiFabVariant`, `TanreiExtendedFabSize`, `TanreiExtendedFabVariant` and the `fab` and
`extendedFab` members of `TanreiSystem`, and the `fab` and `extended-fab` entries of the gallery. The main action
button is not implemented on SwiftUI yet. The FAB menu (`TanreiFabMenu`) stays: it has its own tokens and never used
the removed components.
