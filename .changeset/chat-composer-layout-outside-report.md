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

In a box as wide as its content (`width: fit-content`, an `auto` grid track, an inline block, a flex column that does
not stretch it) a chat composer is still as wide as its parts, with the typing area as wide as its placeholder on one
line, in the layout that width draws: the query container is a box round the line inside the capsule, and the element
writes the line's least and most widths, as it measures them, beside it. One width there differs from before: with a
counter, the counter is counted as wide as it is with `maxLength` characters, as for the layout, so the width no longer
follows the count as the person types.
