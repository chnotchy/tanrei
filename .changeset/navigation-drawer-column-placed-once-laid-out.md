---
'@tanrei/web': patch
---

Navigation drawer: a collapsible modal drawer written open where its column is not laid out now widens over its column
once it is shown (NVD-40). This covers a drawer in a dialog or a sheet that opens frames after the drawer's first
update. Before, its dialog was placed over a column of no size at the window's top-start corner, and it stayed there
with no height when the surface was shown. The column is now watched until it has a size, and its dialog is placed over
it before that frame is painted.
