---
'@tanrei/web': patch
---

Scroll area: `comp.scroll-area.blur.layers` is now read as the number it computes to, so a system that writes it as an
expression (`calc(2 * 3)`) draws the blur in that many layers (SCA-6). Before, the area parsed the custom property's
computed value, which is the text as written: an expression read as no number, and the blur was drawn in one layer.
The value is read through a probe's `flex-grow`.
