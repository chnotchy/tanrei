---
'@tanrei/web': patch
---

Popover, Menu and Date-time picker: a press on the anchor of an open surface whose anchor stands in a non-modal dialog
now closes it once, through the anchor's own toggle. WebKit gives a pressed button no focus: it gives focus to the
nearest element that holds the button and takes focus, here the dialog. The open surface took that for focus leaving
it, emitted `close` with the reason `focus-out`, and the same press then opened it again. Focus that a press on the
anchor or the opener gives an element that holds it is no longer focus leaving the surface. It counts as focus lost
from the surface, which goes back to the anchor or the opener when the surface closes (POP-21, POP-22, MNU-1, MNU-5,
DTM-4, DTM-5).
