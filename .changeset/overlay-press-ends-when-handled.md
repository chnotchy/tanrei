---
'@tanrei/web': patch
---

Popover, Select, Menu and Date-time picker: what an anchored surface keeps of a press now ends once that press has
been handled, not at the person's next press or key. Two things lingered. A surface closed by the product for a press
outside, after that press was over, kept waiting for the next press, so a later press that left focus on nothing
focusable had focus put back on the opener; the opener now takes focus back only for the press that closed it
(POP-22). And focus that a script moved, after a press on the anchor, to an element that holds the anchor (a non-modal
dialog) was taken for the press's own and was not focus leaving; it now is (POP-21, MNU-5, DTM-5). A press is over
once the task of its click is over (a touch moves focus after it is lifted, as its click is dispatched), at once when
it is cancelled, and for a mouse once the task of its release is over.
