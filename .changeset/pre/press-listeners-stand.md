---
"@tanrei/web": patch
---

A switch's drag (SWT-19), a list's reordering press (LST-36) and a touch held in a menu's area (MNU-60) no longer add
`pointerup` and `pointercancel` listeners to the window as the press begins and take them off as it ends: they hear the
release through one passive listener of each type on the window, kept from the first such component's connection
(`DocumentPointerMoves`). A list's touch press no longer adds a `touchmove` listener that may cancel to the document:
the list refuses a carrying touch's scrolling in a listener on itself, on it while it is reorderable — a touch's moves
go to the element it began on. Playwright's WebKit on Linux restyles the whole document for each such listener added
to or taken off the window or the document: on a page of 200 buttons, 200 switches and 3,000 rows, in the image CI runs
the browser tests in, about 70 ms for the `touchmove` one and 6–12 ms for each release one. Nothing changes in what any
of them does, except that a list now hears a release that something else stops from going on past the window.
