---
'@tanrei/web': patch
---

Search: a docked view that the page narrows keeps its start edge on the bar's right to left. The view was placed by its
left edge in either direction, which is the bar's start edge only from left to right. A page's rule on the view's part
that narrows it (`max-inline-size`) therefore put the view's right edge short of the bar's right edge, by however much
narrower the view was. The view is now placed by its start edge: its right edge right to left, which the layout keeps
when the view's width changes. A change of direction places the view again, even where the bar does not move
(SRC-7, SRC-31).

Tooltip: a change of its text, title or shortcut while it is shown is now placed once, in the report of the container's
new size, before the frame of the change is painted. It used to be placed twice: once in the update, where the page was
laid out for it, and once again in that report. A change of its placement, offsets, arrow, inverse or variant is still
placed at once, in the update (TIP-9, TIP-22).
