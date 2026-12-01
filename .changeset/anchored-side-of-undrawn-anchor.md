---
'@tanrei/web': patch
---

Popover, Select and Combobox: an anchored surface placed while its anchor has no box no longer keeps the side it took
there. A popover written open with `placement="top"` inside a dialog that the page's markup writes open used to be
placed before the dialog was shown. Its anchor stood nowhere then, so there was no room above it, and the popover took
the bottom side. It kept that side after the dialog was shown, because POP-5 keeps a side while it has room. A side
taken against an anchor with no box is now dropped, and the first placement against the drawn anchor chooses its side
afresh (POP-2, POP-3, POP-5).
