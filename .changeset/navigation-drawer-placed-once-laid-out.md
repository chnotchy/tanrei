---
'@tanrei/web': patch
---

Navigation drawer: a standard drawer first drawn where it is not laid out now appears as NVD-57, NVD-61 and NVD-62 say
once it is shown. Its items stand at the `scroll-offset` the product gave, and the row that shows the selection is
brought into view. This covers a drawer in a dialog or a sheet that opens frames after the drawer's first frame. Before,
its items had no height to scroll by in that frame, and they stayed at their start when the surface was shown. The
items are watched until they have a size, and placed before that frame is painted. A modal drawer is unchanged: its
opening writes the offset, and its focus brings the selection into view (NVD-19).
