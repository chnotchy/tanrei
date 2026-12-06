---
'@tanrei/web': patch
---

Embedded text input and chat composer: a width that changes while a multi-line input's height moves now ends that
motion in the frame's read phase, before any resize observer's report. Before, the input ended it inside the report of
its own text area, so the box around the text area changed size after the frame had reported every box above it. A
page's own resize observer on a box above the input was then left undelivered, and the browser raised "ResizeObserver
loop completed with undelivered notifications" in Chromium, Firefox and WebKit. Now, while the height moves, each
frame's read phase checks whether the width, the line or the placeholder's lines changed, and ends the motion there.
The change still lands in the frame it happens in (ETI-9), and the report only reads the number of lines.
