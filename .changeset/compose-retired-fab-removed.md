---
'@tanrei/compose': minor
---

Compose: the retired floating action button and extended floating action button are removed. The specs replaced
both with the main action button, and their component tokens no longer exist, so the Compose package named token
types the token build no longer emits and did not compile.

What broke (no alias is kept): `TanreiFloatingActionButton` and `TanreiExtendedFloatingActionButton` are gone, with
`TanreiFabSize`, `TanreiFabVariant`, `TanreiExtendedFabSize`, `TanreiExtendedFabVariant` and the `fab` and
`extendedFab` members of `TanreiSystem`. The main action button is not implemented on Compose yet. The FAB menu
(`TanreiFabMenu`) stays: it has its own tokens and never used the removed components.
