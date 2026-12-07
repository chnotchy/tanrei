---
'@tanrei/web': patch
---

Select, combobox, number input and color input: in the outlined variant, a change of the layout direction while the
field is shown is drawn at once, without a motion (SEL-56, CMB-53, NMI-40, CLI-38). The outline's pieces were laid out
in the layout's direction, so the change swapped which physical sides they drew, and every engine transitioned those
side widths over the state duration (250 ms by default): for that time the outline drew a vertical line at each end of
the gap and none at the container's left and right edges. The pieces are now laid out left to right in either
direction, the first drawing the left side and corners and the last the right ones; right to left, they trade lengths.
Once settled, the outline's pieces stand where they stood before, in both directions.
