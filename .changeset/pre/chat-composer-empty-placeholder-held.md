---
'@tanrei/web': patch
---

Chat composer: while it is empty and shows its placeholder, a letter spacing given to its typing area's tokens, on the
instance or on the root, no longer makes the browser report "ResizeObserver loop completed with undelivered
notifications". The typing area grows to the placeholder's lines in the resize report of the placeholder's copy, below
the typing area the chat composer watches for its line. The chat composer now stops observing the typing area when the
typing area says its number of lines is about to change, and observes it again in the next frame.
