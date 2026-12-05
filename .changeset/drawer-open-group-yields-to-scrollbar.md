---
'@tanrei/web': patch
---

Navigation drawer: while the groups of a collapsible modal drawer that opens with a group open are still unfolding, a
press on the items themselves rather than on a row (their scrollbar, taken to drag it, or their own padding) now also
stops the drawer from keeping the focused row in view, as a turn of the wheel, a touch that moves or a key that scrolls
already did: the items stay where the reader drags them (NVD-19, NVD-57).
