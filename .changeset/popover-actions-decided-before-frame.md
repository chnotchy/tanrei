---
'@tanrei/web': patch
---

Popover: when only its actions change size — a face of their labels arrives, or a token or a design system is switched
on the document's root — whether they are a row or a column, and the width of a column at their own widths (end), are
decided in the frame that draws the change. Before, that frame drew the new labels with the old arrangement, and the
arrangement followed one frame later. The popover now hears a face arrive (`loadingdone`, and `document.fonts.ready`
after a layout measured while a face loaded) and a change of the root's attributes before the frame, and lays its
actions out there. A style or token written on an action or on another ancestor, or a style sheet added, is still
decided one frame later.
