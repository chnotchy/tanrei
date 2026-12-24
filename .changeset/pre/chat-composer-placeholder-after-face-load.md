---
'@tanrei/web': patch
---

Chat composer: in a box as wide as its content, a chat composer whose typing area draws in a web face is as wide as its
placeholder in that face once the face has loaded. The placeholder is measured on a canvas, which no resize report
follows, so a face that arrived after the first measure left the composer as wide as the fallback face drew the
placeholder until some other change measured it again. It now measures again when a face's load ends, and once the
page's faces are ready where it measured while one was loading, through the one subscription to the page's fonts that
every connected chat composer shares.
