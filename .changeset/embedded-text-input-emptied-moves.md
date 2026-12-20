---
'@tanrei/web': patch
---

Embedded text input: a multi-line value emptied while a placeholder longer than a line is set — by setting `value`
(a chat composer cleared after sending) or by deleting the last character — now moves its height from the one shown to
the placeholder's lines, as any other change of its value does, instead of jumping there in one frame. The placeholder's
copy makes the box as tall as its lines in the layout of the frame the value empties, so the height read then was
already the end height and no motion started; the motion now starts from the lines last fitted. In WebKit the emptied
input also no longer falls to no height at all: the copy asked the text area beside it whether its placeholder shows,
and WebKit restyles no sibling of a text area whose value a script empties; it now asks the box that holds both.
