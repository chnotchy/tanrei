---
'@tanrei/web': patch
---

Embedded text input: while a multi-line input is empty and shows its placeholder, the layout now makes it as tall as
the placeholder's lines, between `minRows` and `maxRows`. Before, the input measured those lines and wrote its height
inside a resize observer's report. A page's own resize observer on any box above the input was then left undelivered
whenever a width or a letter spacing changed the number of lines, and the browser raised "ResizeObserver loop completed
with undelivered notifications" in Chromium, Firefox and WebKit. Now the copy of the placeholder that the input
measures is laid out in the input's box, bounded by `minRows` and `maxRows`, and the text area stands over that box
while the placeholder shows. The height therefore changes in the frame of the change, and the report only reads the
number of lines and sends `rowschange` (ETI-9, ETI-22). The copy's own box is no longer watched.

An empty multi-line input with no placeholder is now sized by its text, as it is with a value, where the browser does
that (`field-sizing: content`), instead of by a height the input writes.
