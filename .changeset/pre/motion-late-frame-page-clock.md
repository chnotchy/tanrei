---
'@tanrei/web': patch
---

Under a page clock (Playwright's `page.clock`, a test's fake timers), a surface opened or closed now plays its motion
from the first frame callback the clock runs again. Whether a frame is drawn late was read across two clocks: the
page's `performance.now()`, which a page clock replaces, against the document's timeline, which it does not. A clock
held at a time ahead of the timeline made every frame callback it ran look late, so a motion stood at its start until a
second callback, which a test that runs the clock by one frame never ran. How long after its date a frame is drawn is
now read on one clock, from the frame callbacks' own time to `performance.now()`; in a frame the engine draws, those
callbacks' time is the timeline's, so nothing changes outside a page clock.
