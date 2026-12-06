---
"@tanrei/web": patch
---

A switch's drag (SWT-19), a list's reordering press (LST-36), a touch held in a menu's area (MNU-60) and files dragged
within a drop zone (DRZ-7) no longer add a `pointermove` listener to the window as the press or drag begins and take it
off as it ends: they follow the document's pointer moves through the one passive listener a popover and a tooltip use
(`DocumentPointerMoves`). Playwright's WebKit on Linux restyles and lays out the whole document after a `pointermove`
listener that may cancel is added to the window or the document or taken off: on a page of 200 buttons, 200 switches and
3,000 rows, in the image CI runs the browser tests in (2 CPUs), 65–98 ms for each add and each removal, so every press
paid for two. The list still cancels the moves of the pointer that carries an item, in a listener on itself kept from
its construction. Nothing changes in what any of them does.
