---
'@tanrei/web': patch
---

Dialog: changing the container's padding (a product's `::part(container)` rule, or the padding token) or the room the
scrolled part has (a larger headline in a short window, which makes everything scroll together) no longer makes the
browser report "ResizeObserver loop completed with undelivered notifications". While the dialog writes what changes the
size of the parts it watches in a resize report, it stops watching them, and watches them again in the next frame, as it
already did when its actions turn. A dialog as wide as its actions also draws them as a row from its first frame, and a
padding that grows keeps them a row: before, they were drawn as a column for one frame, because whether they fit was
measured before the dialog took the width the row and the padding give it (DLG-7, DLG-10, DLG-12).
