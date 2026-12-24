---
'@tanrei/web': patch
---

Snackbar: when only its text changes — its face arrives, or a token of its type or a design system is switched on the
document's root — the action moves to its own row, and the expand button appears or goes, in the frame that draws the
new text. Before, that frame drew the new text with the old layout, and the layout followed one frame later. The
snackbar now hears a face arrive (`loadingdone`, and `document.fonts.ready` after a layout measured while a face
loaded) and a change of the root's attributes before the frame, and decides its layout there. A token written on
another ancestor, or a style sheet added, is still laid out one frame later.

A snackbar drawn in place with its action on its own row, or expanded, now keeps its height while it measures its
text. It was laid out shorter for that measurement, and in Safari the page's scroll position moved by as much and
stayed there.
