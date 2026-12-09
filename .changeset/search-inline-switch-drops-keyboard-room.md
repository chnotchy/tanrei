---
'@tanrei/web': patch
---

Search: a full-screen or dialog view switched to `inline` while the on-screen keyboard is up no longer keeps the
keyboard's room. The room the view had kept above the keyboard stayed written on it, and drawn in place it still padded
the full-screen view's content by the keyboard's height (304 px instead of 4 under a 300 px keyboard, the view 541 px
tall instead of 480) and shortened the dialog view (117 px tall instead of 241). It is taken off as the view is drawn
in place, and read again when the view is shown over the window. Switched back from `inline` while still expanded, the
view is now modal over the window again: it stayed open as a plain dialog, in the page and not modal (SRC-9, SRC-40).
