---
"@tanrei/docs": patch
---

The documentation site (not published) no longer moves the head of a component's page while the browser is still
reading the page. A browser draws a long page before it has read all of it, and the head's facts and platforms are
description lists laid out in as many columns as the facts read so far: a frame drawn with three of the five
platforms read gave each a third of the width, and they moved when the other two were read. A component page's
document head now asks the browser not to draw the page until the platforms under its head have been read whole
(`<link rel="expect" blocking="render">`; engines that do not know it draw the page as before). A status tag holds the
room of its glyph from its own start tag (`data-icon`) instead of from its glyph's `span`, so a frame drawn between the
two no longer moves its word 18 px along the line.
