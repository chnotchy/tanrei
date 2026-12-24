---
'@tanrei/web': patch
---

Tooltip: every placement now keeps the edges that hold its place when its size changes, in either direction. A tooltip
was placed by its left and top edges, except `top-start` and `bottom-start` right to left. So a change of its text or of
the page's rule on it moved the edge that mattered until the follow loop placed it again: the end edge of `top-end` and
`bottom-end`, the edge that faces the anchor of the side placements (`start`, `end` and their `-top` and `-bottom`
variants), the bottom edge of `start-bottom` and `end-bottom`, and the bottom edge of a tooltip above its anchor. Each
placement now writes the edge it is aligned by along its side, and the edge that faces the anchor across it, counted
from the matching edge of its window, which the layout keeps when the size changes (TIP-9, TIP-20, TIP-22). A tooltip
centred on its anchor has no edge that holds its place along that side, so it is still placed by its left or top edge
there, and the follow loop centres it again.

An `inline` tooltip with no positioned ancestor is now placed against its anchor when the page's body has a margin: its
edges were counted from the body's box, and the browser counts them from the start of the page (TIP-9).
