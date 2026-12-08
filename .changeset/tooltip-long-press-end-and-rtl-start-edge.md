---
'@tanrei/web': patch
---

Tooltip: a touch long-press no longer adds listeners to the document. The tooltip added a `pointerup` and a
`pointercancel` listener to the document at each long-press, and took them off when the finger lifted. Adding or
removing such a listener costs 6–12 ms each in WebKit on Linux. The end of a long-press is now heard through the
listeners that every press-end user shares on the window, kept from the first connection (TIP-3). The tooltip still
stays for the touch timeout after the finger lifts or the touch is cancelled, and a mouse's release still ends nothing.

Tooltip: a tooltip placed `top-start` or `bottom-start` now keeps its start edge on the anchor's when its width changes
right to left. It was placed by its left edge in either direction, which is the start edge only from left to right.
Right to left, a change of its text or of the page's rule on it moved its start edge until the follow loop placed it
again. It is now placed by its right edge right to left, which the layout keeps when its width changes (TIP-9, TIP-20,
TIP-22).
