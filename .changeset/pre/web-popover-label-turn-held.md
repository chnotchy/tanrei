---
'@tanrei/web': patch
---

Popover: actions that turn between a row and a column because of a change to their labels alone (a page's rule on the
labels' letter spacing or size) no longer raise "ResizeObserver loop completed with undelivered notifications". The
popover laid the actions out in the report of their labels and let go of the actions and labels it changed, but the
surface, whose size the placement watches with its own observer, changed height in that report too, above the labels the
report heard. The popover now lets go of the surface as well until the next frame (`FollowController.holdSized()`,
reached through `AnchoredSurfaceController.holdSize()`), and the frame of the change still draws the actions turned.
