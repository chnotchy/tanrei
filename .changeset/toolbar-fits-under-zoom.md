---
'@tanrei/web': patch
---

Toolbar: a toolbar under a CSS zoom now decides which items it hides into the overflow menu from lengths in its own
pixels. Before, it measured its items on the page (`getBoundingClientRect()`, drawn at the zoom) against its
container's length and padding in its own pixels: under a zoom of 1.5 the items needed half as much length again as
the room it had, so a docked toolbar hid every item, and a floating or inline one hid every item once its box changed
size. A zoom changes no length in the toolbar's own pixels, so nothing reported its end, and the items stayed hidden
after it until the box changed size again. The lengths written on the spaces between items (TBR-16) and the hit areas
measured between them (TBR-9) are now measured in the toolbar's own pixels too (TBR-18, TBR-19).
