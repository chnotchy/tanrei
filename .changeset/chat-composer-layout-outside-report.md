---
'@tanrei/web': patch
---

Chat composer: when its width turns its layout between inline and stacked inside a box the page watches with its own
resize observer, the browser no longer reports "ResizeObserver loop completed with undelivered notifications". The
layout was decided in the resize report of the capsule's width and changed the capsule's height after the page's box
had been reported. The stylesheet now draws the layout from the capsule's own width: the width under which it is
stacked (the larger of `layout.inline-min-width` and what the inline layout needs beside the typing area) is measured
as before and written as a container query, and the report only puts the parts in the order drawn, for the focus
order. The turn is still drawn in the frame of the width's change, and every layout is drawn as before, box for box.

What changes: the capsule is a size container, so a chat composer has no inline size of its own. In a box as wide as
its content (`width: fit-content`, an `auto` grid track, an inline block, a flex column that does not stretch it) it
was as wide as its parts and typing area; it is now as narrow as nothing. Give it a width, or put it where its
container gives it one, as the documentation's examples do.
