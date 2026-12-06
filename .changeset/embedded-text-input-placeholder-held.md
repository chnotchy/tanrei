---
'@tanrei/web': patch
---

Embedded text input: a multi-line input that is empty and shows its placeholder no longer makes the browser report
"ResizeObserver loop completed with undelivered notifications" when its width changes. While the placeholder shows, the
input is as tall as the placeholder's lines, which it measures and writes in the resize report of its text area. It now
stops observing the text area for that write and observes it again in the next frame, as the dialog does with the parts
it watches.

A letter spacing given to the input's tokens, on the instance or on the root, changes the placeholder's lines without
changing any size of the text area. The input now hears that change and grows to the placeholder's lines at once, so
the placeholder is no longer cut (ETI-9, ETI-22). A letter spacing given to `::part(input)` still cuts the placeholder,
because the copy the placeholder is measured on does not take the part's rules.
