---
'@tanrei/web': patch
---

Date-time picker: a docked picker wider than the room beyond its anchor's start edge is now drawn from its first frame
as wide as it rests and where it rests. One example is a time picker that takes the horizontal layout in the room below
its anchor. Before, it was as wide as the room beyond the edge its placement wrote. In a window 480 px wide it was
first drawn 388 px wide, against the window's far edge. Each later placement moved it back by the viewport margin, and
it grew by that margin, so it crept a frame at a time to 464 px at the margin, on opening and on a page written with it
open. The docked surface is now as wide as its content under its cap, wherever its edge is written. A placement
measures the width it draws, and the picker is placed again in the same step as the arrangement that changes its width
(DTM-2, DTM-9, DTM-41, MOT-4).
