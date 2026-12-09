---
"@tanrei/web": patch
---

A popover (POP-48) and a tooltip (TIP-1) no longer add a `pointermove` listener to the document as the pointer comes
onto them and take it off as it leaves: they follow the document's pointer moves through one passive listener, kept
from the first popover's or tooltip's connection to the last one's disconnection (`DocumentPointerMoves`,
`src/primitives/document-pointer-moves.ts`). Playwright's WebKit on Linux restyles and lays out the whole document,
and paints the whole view again, after a `pointermove` listener is added to the document or taken off: on the
documentation's Button page, in the image CI runs the browser tests in (2 CPUs), 450–500 ms each time the pointer
crossed onto a popover's surface or off it, and a press that followed landed in that repaint. Now the pointer
crossing a popover costs a restyle of 2–3 ms there. Nothing changes in what the popover or the tooltip does.
