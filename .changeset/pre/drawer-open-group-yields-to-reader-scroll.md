---
'@tanrei/web': patch
---

Navigation drawer: while the groups of a collapsible modal drawer that opens with a group open are still unfolding, a
reader who scrolls the items is no longer pulled back. The drawer keeps the focused row in view until the groups settle,
and it used to go on doing so after the reader had scrolled, for up to the length of the opening motion. It now stops
as soon as the reader scrolls the items themselves (a turn of the wheel, a touch that moves, or a key that scrolls), and
the items stay where the reader took them (NVD-19, NVD-57).
