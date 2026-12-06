---
'@tanrei/web': patch
---

Snackbar: a change that resizes the message alone — a product's `::part(supporting-text)` rule that changes its size,
line height or letter spacing, or a token written on an ancestor other than the root — now draws the action on its own
row and the expand button in the frame of the change. Before, the snackbar put that layout off to the next frame, so
the message was drawn once in the new size with the old layout. It now lays itself out in the resize report of the
text, and while it writes it stops watching what it measures and watches it again in the next frame, as the dialog does,
so that the browser still reports no "ResizeObserver loop" error. Snackbars now share the resize observer the dialog,
the side sheet and the date-time picker use (SNK-16, SNK-23).
