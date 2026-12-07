---
'@tanrei/web': patch
---

A button group in a production build no longer watches its size or measures its Buttons: the check of whether a row
fits its space, or a full-width row can be shared equally, only reports in a debug build, and its resize observer and
layout reads now run only there. Building 100 groups of two Buttons instead of 10 reads 540 more times from the page's
layout and style, where it read 1350 more (none of them a rectangle now, 900 before). Bundled alone and compressed
with gzip -9, the button group is 123 bytes smaller and `@tanrei/web/all` 141. Debug builds report as before.
