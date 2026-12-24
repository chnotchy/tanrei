---
'@tanrei/web': patch
---

Date-time picker, docked: actions that turn between a row and a column because of a change to their labels alone (a
page's rule on the `actions` part's letter spacing or label size) no longer raise "ResizeObserver loop completed with
undelivered notifications". The picker laid the actions out in the report of their labels and let go of what its shared
resize watch observes, but the docked surface and its body are also watched by the observer that places the surface
beside its anchor, and they changed height in that report, above the labels the report heard. The picker now lets go of
them there as well until the next frame (`FollowController.holdSized()`), when the actions turn and when the whole
surface starts or stops scrolling as one; the frame of the change still draws the actions turned.
