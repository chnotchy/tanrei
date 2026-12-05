---
'@tanrei/react-native': minor
---

React Native: the retired floating action button and extended floating action button are removed. The specs replaced
both with the main action button, and their component tokens no longer exist, so the React Native package named
generated token types and `system.components` members that the token build no longer emits.

What broke (no alias is kept): `FloatingActionButton` and `ExtendedFloatingActionButton` are gone, with their props,
variant, size, icon-props and ref types (`FloatingActionButtonProps`, `FloatingActionButtonVariant`,
`FloatingActionButtonSize`, `FloatingActionButtonIconProps`, `FloatingActionButtonRef`, and the same five for
`ExtendedFloatingActionButton`), and their entries in the example gallery. The main action button is not implemented on
React Native yet. The FAB menu (`FabMenu`) stays: it has its own tokens and never used the removed components.
