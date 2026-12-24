---
'@tanrei/web': patch
---

Text input: in a right-to-left layout, an outlined field's outline lies on its container at every width. The outline
was drawn left to right and mirrored, and at a fractional width the engines placed the mirrored outline off the
container: WebKit mirrored it about the centre of its box snapped to device pixels, so the whole outline stood up to a
quarter of a pixel off (15/64 px toward the label at 329.74 px wide, so that the gap opened 3.77 px before a floated
label instead of 4), and Chromium drew its sides between device pixels, blurred over three of them. The outline's pieces
are now laid out in place in either direction: the first draws the left side and corners and the last the right ones,
and in right-to-left they trade lengths, so a change of direction while the field is shown still changes the widths of
no side and starts no motion (TXI-34). Left to right, every engine draws the field as before, pixel for pixel; right to
left, WebKit and Firefox draw it as before but for a gap's end, which can move by a device pixel to where the label's
room is laid out, and Chromium draws the sides sharp (TXI-13, TXI-16). No recorded fixture draws an outlined text input
right to left, so no baseline changes.
