---
'@tanrei/web': patch
---

Text input, Select, Combobox, Number input and Color input: in an outlined field, the outline no longer crosses the
last letters of a floated label that is about as wide as the room it is given. The gap in the outline had the same
maximum width as the label, but starts notch-padding before the label, so a label at that maximum ran up to
notch-padding past the end of the gap (seen in Chromium, Firefox and WebKit). The gap's maximum is now the label's room
plus notch-padding on each side. The label's room also ends at least notch-padding before the end corner, so the outline
keeps its end corner whole. Where the end padding is narrower than the corner radius plus notch-padding (a small field
beside a glyph, or a preset with a larger corner), a long floated label wraps a little sooner (TXI-13, SEL-15, CMB-8).
