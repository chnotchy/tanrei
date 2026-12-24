---
'@tanrei/web': patch
---

Anchored surfaces (popover, menu, docked date-time picker, tooltip, select, combobox, search view, FAB menu, slider
value indicator): when the page changes an attribute on an ancestor of the anchor in an animation frame callback (a
`dir`, or a class that moves the anchor), the surface now moves with the anchor in the frame that moves it. Before, the
surface stayed where it was for that frame and caught up one frame later: a docked date-time picker whose holder turned
right-to-left was drawn at the window's left edge while its anchor was already at the right. The follow loop now
checks the placement in the mutation observer's report of such a change, not only in the next frame. Changes the
component makes to its own host and shadow root are still checked in the next frame, as before (POP-5, POP-34, MNU-2,
DTM-2).

The follow loop no longer tries a fallback when an intersection observer cannot take the document as its root. Every
browser the package supports can.
