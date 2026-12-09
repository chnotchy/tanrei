---
'@tanrei/web': patch
---

Smaller production bundles, with nothing else changed: more checks that only report in a debug build no longer leave
their work in a production build. Bundled alone and compressed with gzip -9, the chip field is 651 bytes smaller, the
combobox field 521, the file item 496, the chat composer 476, the avatar 465, the combobox 455, the file upload 263,
the text input 134, the resizable frame 103, the list 58, three other bundles with a text input 126 to 136, and
`@tanrei/web/all` 447. Debug builds report as before.
