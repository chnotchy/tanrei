---
'@tanrei/web': patch
---

A surface opened or closed at the end of a long task plays its motion again in Firefox and Chromium. Both engines can
date the first frame drawn after such a task from a refresh that fell due early in it, and the next frame from its own
time, the task's length later: a motion played from that first frame stood at its start there and was over in the next,
so a modal or held navigation drawer (and a collapsible one narrowing to its column), a dialog, the side and bottom
sheets, the modal layer, the image preview, the date-time picker, a menu, a popover and the FAB menu were drawn at their
start, then at their end, with no frame between. A frame drawn longer after its date than its date is after the frame before the task now holds them at
their start, and the next frame plays them.

The hold adds 44 bytes to the size-transition bundle (the element that animates a change of size starts its motion through the same code), within its budget of 11218 bytes now that production bundles leave out the code only debug builds run.
