---
'@tanrei/web': patch
---

Number input and Resizable frame: the end of a press on a stepper or a handle (its `pointerup` or its
`pointercancel`) is now heard by the shared listeners on the window that the package keeps from the first connection,
not by a pair of listeners added to the window at each press and taken off at its end. In WebKit on Linux each
listener added to the window or taken off it cost 6–12 ms on a large page. What a press does is unchanged: a held
stepper stops and emits `change` once when the press ends or is cancelled, the click that ends the press is not a
second step, and a handle's size indicator is drawn until the press ends (NMI-26, NMI-27, RSF-10). The Number input
grows by 274 bytes gzip and the Resizable frame by 233.
