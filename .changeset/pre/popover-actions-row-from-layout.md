---
'@tanrei/web': patch
---

Popover: the container counts its actions in one row at their own widths (POP-7) by layout alone, never by a width
the script writes. A column of actions is drawn as a row that wraps, each action on a line of its own, so the container
is as wide whichever way the actions stand. An action whose own width changes while the others keep their place (its
label size set on it, a face that reaches it) now widens or narrows the container in the frame of the change, where it
was drawn one frame late. Deciding whether the actions are a row or a column no longer changes the container's width,
so a change of the container's width and of an action's width in the same frame cannot leave a resize observer's
report undelivered. A change that turns the actions from a row to a column, reported by that action alone, is still
decided in the next frame.
