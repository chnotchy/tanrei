---
'@tanrei/web': patch
---

Date-time picker, docked, right to left: the surface is now placed by its right edge, its start edge, instead of its
left edge. When the surface changes width, its start edge stays aligned with the anchor's in the same frame. Before,
in Firefox and WebKit, a page rule that widened the action labels (`::part(actions)`) turned the actions to a column,
and for one frame the surface was drawn 4.6 px away from the anchor's edge. The surface was placed again one frame
later. Right to left, the surface can now also use the whole window's width. Before, a surface shown with the vertical
layout had only the room between its left edge and the window's right edge, so it kept the vertical layout when
`layout` changed to `horizontal` or `auto` (DTM-2, DTM-9, DTM-41).
