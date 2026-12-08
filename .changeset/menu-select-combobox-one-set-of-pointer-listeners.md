---
'@tanrei/web': patch
---

Menu, select and combobox: telling a pointer that moves from one at rest under content that scrolled (WebKit sends a
`pointermove` at the same place then; MNU-8, SEL-32, CMB-26) now uses the page's one set of passive pointer listeners
— the document's `pointermove` and the window's `pointerup` and `pointercancel` that the popover, tooltip, switch,
list, drop zone and menu already share — instead of adding a second set of its own on the window as the first menu or
list connected. WebKit restyles the whole document when such a listener is added or taken off, so a page now pays for
that once instead of twice. What counts as a move, and when it is read, is unchanged. The select and combobox bundles
grow by about 0.2 kB gzip (they now include the shared listener module); the others that include it shrink slightly.
