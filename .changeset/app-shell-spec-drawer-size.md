---
---

App shell spec: where it places a navigation drawer before the drawer's code runs (APS-24 and the web notes), it now
names the drawer's size, as the drawer's own spec does, instead of its retired density: the collapsed column is
`comp.navigation-drawer.collapsed.container.width.medium`, or `.small` while the drawer's size is small, and the
stylesheet reads `size="small"`. The web already did this; nothing changes in any package.
