---
'@tanrei/web': patch
---

Cloak: two elements no longer change height when they are defined.

- A Button in an Empty state's actions whose label is longer than its line (EMP-6, EMP-11) is held at the line's width
  and wraps its label, its lines centred between the size's block paddings, as it is drawn once both elements are
  defined. It used to be held on one line, so a label of three lines in a column of 14rem was 36 px high before and
  68 px drawn, and the page below it moved.
- A keycap that holds no keys of its own stands on the baseline of the text beside it at the height its label is drawn
  at (KBS-15). The empty line that sets its baseline is now a line of the label's text role, its line height included,
  so an engine rounds it as it rounds the drawn label. It used to be a line of no height, and a small cap stood up to a
  pixel higher than drawn: in Cupertino, in Chromium, the line of text that held two small shortcuts was 20.5 px high
  before and 21.48 px once they were defined. The held cap is as high as the drawn one: its size's height, or that
  line where it is taller, to which the edges add only their difference, as the element draws them.
