---
'@tanrei/web': patch
---

Dialog, side sheet and date-time picker: when a web font for the actions' labels finishes loading and the longer labels
no longer fit a row, the actions now turn to a column in the frame that first draws the labels in that font, in every
browser. Before, they stayed a row until something else changed the size of the
dialog, the sheet or the picker: an action that shares the row keeps its width while its label grows, so the action's
own size gave no signal, and the date-time picker watched no action at all. Each of them now watches the label inside
every action (the Button's `label` part), as the popover does, and lays the actions out in the resize report of that
frame; while it changes their size it stops watching what it changes, and watches it again in the next frame. The
popover's way of doing this is now one shared piece (`ActionWatch`), used by all four; the popover behaves as before
(DLG-10, SSH-11, DTM-34, POP-7, POP-15).
