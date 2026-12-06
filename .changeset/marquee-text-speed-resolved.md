---
'@tanrei/web': patch
---

Marquee text: `comp.marquee-text.speed` is now read as the number it computes to, so a system that writes it as an
expression (`calc(15 * 4)`) moves the text at that many pixels a second (MRQ-4). Before, the line parsed the custom
property's computed value, which is the text as written: an expression read as no number, and the text moved at
1 pixel a second. The value is read through the pass probe's `flex-grow`.
