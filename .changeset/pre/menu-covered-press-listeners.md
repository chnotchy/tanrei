---
"@tanrei/web": patch
---

A press on the part of a menu's surface a submenu covers (MNU-47) no longer adds a `pointerup` and a `pointercancel`
listener to the window with `once` for each press. The one the press did not end with was never taken off, so they
piled up, one more for every such press, and Playwright's WebKit on Linux spent 6–12 ms restyling the whole document for
each one added. The press now hears how it ends through the window's listeners the menu keeps from its connection
(`DocumentPointerMoves`). What the press does is unchanged: it closes the submenu only and activates nothing.
