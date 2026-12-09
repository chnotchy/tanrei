---
'@tanrei/web': patch
---

Date-time picker: in a window so short that the header and the actions leave the body less room than a line, the whole
picker now scrolls as one — the header and the actions with the body — as DTM-36 says. Before, the body was squeezed to
a strip a few pixels tall between a header and actions that never moved, because the length of a line was read from a
custom property, whose computed value is the expression it is written as, and so as 0. When the picker turns to
scrolling whole, or back, in a resize report, it stops watching its parts until the next frame, so the browser reports
no "ResizeObserver loop completed with undelivered notifications".
