---
'@tanrei/web': patch
---

Toolbar: a toolbar that a product moves to another slot of its own shadow root no longer raises "ResizeObserver loop
completed with undelivered notifications". The toolbar watches
every box that holds it, and learns that they changed only when its resize observer reports its container. It started
watching the new boxes inside that report. A frame skips a new observation that lies no deeper than the boxes it has
already reported, and these boxes lie above the container, so they were left undelivered. This showed whenever the move
changed nothing the toolbar shows. The toolbar now lets go at once of what it no longer watches, and gives what it
watches anew to its observer in the next frame callback, never inside a report. Each new box is reported in that frame
at the size it has then, and what is shown is decided as before, in the frame of the change (TBR-18, TBR-19).
