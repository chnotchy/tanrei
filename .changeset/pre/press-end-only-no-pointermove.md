---
'@tanrei/web': patch
---

Number input, Resizable frame and Carousel: an element that hears only how a press ends no longer keeps a
`pointermove` listener on the document. A number input or a resizable frame on a page with nothing that follows the
pointer kept one from its connection, and adding one (passive) cost 8–10 ms of restyling the whole document in WebKit
on Linux. The menu's press on a covered submenu and the select's mouse press no longer count toward that listener
either; the menu and the select keep it for what follows the pointer. A carousel no longer adds a `pointerup` and a
`pointercancel` listener of its own to the window at each connection: it hears how a press ends through the one pair
the package keeps on the window from the first connection, so a page of many carousels adds that pair once, not once
per carousel. What a press does is unchanged: a held stepper stops at the press's end or cancel, a handle's size
indicator is drawn until the press ends, and a press on a carousel holds its autoplay until its release or its cancel
(NMI-27, RSF-10, CRL-33).
