---
'@tanrei/web': patch
---

A FAB menu written open in the page's markup now has every item whole in its first frame, as FBM-19 and MOT-4 say,
whatever the browser styles in between. Each item wrote its stagger order as its box's whole `style` attribute, so the
change of order the menu makes as it opens took away the hold the appearance had put on the box's transitions; the
items told an order other than 0 then lost the hold until the appearance put it back, and a style read in between
started their entrance (opacity and scale) instead of drawing them whole. The order is now written as one property of
its own (`styleMap`), and the hold stays.
