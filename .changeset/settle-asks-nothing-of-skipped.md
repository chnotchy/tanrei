---
'@tanrei/web': patch
---

Every element: settling no longer asks anything of an element the page may skip as it is let go. Whether an element
is drawn is asked from the root of its flat tree down, of what the page draws only (each element's `display` and
`content-visibility`, once for all the elements let go together), and an element found drawn is watched by nothing: a
page of a hundred rows drawn at once observes none of them. The others are told by the page's first resize observer,
which reports nothing the page skips. An element inside a subtree `content-visibility` skips (a closed `<details>`, a
box of `content-visibility: auto` far from the view, such as a long table of tokens) was asked whether it was drawn,
and the browser styled the whole skipped subtree there and then to answer: on a component page of the docs, 60 ms of
forced style recalculation while the page loaded. Such an element now carries
`data-tanrei-skipped` until it is first drawn, which starts no transition in it, and settles from that frame, so it is
still first shown at rest.

The `size-transition` bundle's budget goes from 11 100 to 11 218 bytes (gzip), with the maintainer's approval: the
118 bytes are the code that tells skipped content from drawn content without asking it.
