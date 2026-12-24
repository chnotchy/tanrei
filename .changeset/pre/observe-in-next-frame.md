---
'@tanrei/web': patch
---

Overlays placed against an anchor (menu, the lists of select and combobox, tooltip, popover, search view, FAB menu,
docked date-time picker, slider) and toolbar: an overlay that a product opens in the report of its own resize
observer, and a toolbar whose content a product changes there, no longer make the browser raise "ResizeObserver loop
completed with undelivered notifications". An overlay that started to follow its anchor gave the root element to its
resize observer at once, in the update the product's report had started, and the toolbar gave what it watches anew in
the microtask after its items had drawn: an element given to an observer among a frame's reports, no deeper than the
last box reported, is left for the next frame. Both now give it in the next frame callback, through one primitive
(`observeInNextFrame()`), as they already did after a change inside their own reports.
