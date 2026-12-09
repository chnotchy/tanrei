---
'@tanrei/web': patch
---

A text a component measures (the marquee text, the description list's terms, the breadcrumbs, the chat composer's
placeholder, the snackbar, the popover, the glyphs) is measured again when a script adds a face to `document.fonts` that
has already loaded, or takes a face out with `delete()` or `clear()`. No font event tells of such a change, in any
engine, so the component kept the fallback face's measure (a marquee text measured 339 px where the added face drew
247.6 px). While a component that measures text is connected, the shared font watch now stands in front of the
document's `document.fonts.add`, `delete` and `clear`, and tells every component in the next frame; it puts the set's
own methods back when the last one disconnects.
