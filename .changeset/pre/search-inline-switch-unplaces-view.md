---
'@tanrei/web': patch
---

Search: a docked view switched to `inline` while it is shown now sits and sizes as a search drawn inline from the start.
The view kept the top, start edge, width and height limit its docked placement had written in the window's pixels, and
drawn in place those moved it away from the bar (by the bar's own distance from the window's top and start edge: 77
and 16 px in the test) and held its width when its holder narrowed. They are taken off as the view stops being docked,
and the view is placed anew under the bar, from its first frame, when it is docked again (SRC-7, SRC-31).
