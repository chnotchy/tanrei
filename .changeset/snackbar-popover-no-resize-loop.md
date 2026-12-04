---
'@tanrei/web': patch
---

Snackbar and Popover: the browser no longer logs "ResizeObserver loop completed with undelivered notifications" when
they lay themselves out. A snackbar moved its action to its own row, or drew or took away its expand button, inside
the report of a resize observer that watched its bar and its host, which that layout resized. A popover turned its
actions from a row to a column inside a report that watched its container, which that turn made taller. Each now
watches what its layout reads, never what the layout changes: the width it has (a box of no height beside the bar, or
inside the container), and parts that lie deeper than anything the layout resizes. A layout that follows a change of
width is still drawn in the frame of that change.

Icons: a component that takes a glyph away in a render (a snackbar's expand button, as it widens) no longer leaves the
glyph watched. The removed glyph was reported once more at no size, which raised the same error when that render ran
inside a resize observer's report.

Popover: a change of direction made in a frame callback now moves the popover beside its anchor in the frame that
draws the change, not one frame later.
