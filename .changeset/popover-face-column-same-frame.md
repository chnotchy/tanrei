---
'@tanrei/web': patch
---

Popover: when a web font for the actions' labels finishes loading and the longer labels no longer fit a row, the
actions now turn to a column in the same frame that first draws the labels in that font. Before, Firefox drew one frame
with the new labels still in a row. The popover waited for the page's font events (`loadingdone`,
`document.fonts.ready`), and Firefox sends them after that frame. The popover now also watches the label inside each
action (the Button's `label` part). An action that shares the row keeps its width while its label grows, so the
action's own size gave no signal. The popover lays the actions out in the resize report of that frame. It stops
watching the actions and their labels while it changes their size, and watches them again in the next frame. A style
or a token written on one action, or on an ancestor other than the root, is now laid out in the frame of the change
too, not one frame later (POP-7, POP-15).
