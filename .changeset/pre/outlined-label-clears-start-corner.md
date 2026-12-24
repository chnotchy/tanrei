---
'@tanrei/web': patch
---

Text input, Select, Combobox, Number input and Color input: in an outlined field, the outline's start corner no longer
reaches the first letter of a floated label. The label started at padding-inline whatever the corner, while the gap in
the outline opens only after the whole start corner. Where the corner as drawn is wider than padding-inline less
notch-padding, the corner came closer to the label than notch-padding, or ran over it: in the cupertino preset, whose
10 px corner smoothing draws at 12.4 px, the outline ran 0.4 px over the label's first letter in small and medium in
Chromium and WebKit, came within 2 px of it in Firefox (which draws that corner unsmoothed), and left 3.6 px before it
in large. The floated label now starts at padding-inline, or at the corner's radius as drawn plus notch-padding where
that is further, so that the gap holds the label with notch-padding on each side, as it already did at the end. Where
the start moves in, the label's room is that much narrower, so a long floated label wraps a little sooner, and the
label moves along the line as it floats. The default system and the m3-like preset, whose corners fit within
padding-inline less notch-padding, draw as before (TXI-13).
