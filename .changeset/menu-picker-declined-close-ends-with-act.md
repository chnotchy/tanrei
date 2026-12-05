---
'@tanrei/web': patch
---

Menu and Date-time picker: a close the product declined (it kept the surface open) no longer stops every later
request. Each kept a flag from its first `close` until `open` changed, so after one declined close, Escape, a press
outside, focus leaving, an activated item (Menu) and Cancel, OK or a completed choice (Date-time picker) asked nothing
more while it stayed open, and the Date-time picker committed no choice either. Each act of the person's now asks again,
as a Popover's does (MNU-5, MNU-6, DTM-5, DTM-6, DTM-7). One act still asks once: a press outside that also moves
focus, and Escape that the product answers by moving focus outside, each emit one `close`.
