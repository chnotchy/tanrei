---
'@tanrei/token-engine': patch
'@tanrei/cli': patch
---

Tokens: a count or a limit is never below zero, and the build now says so. A `number` token whose meaning has a bound
declares it in `$extensions["dev.tanrei.range"]` (`{ "minimum": 0 }`, or `{ "exclusiveMinimum": 0 }` where zero
means nothing), and every system is refused a value outside it: the default system, a preset, and a product's layer in
`tanrei build`. The error names the token, the value, and the layer file or document that wrote it (through an alias,
the token at the end of it). Before, a negative value reached each platform, which read it its own way: the web drew a
code block whose `syntax.max-length` was -5 as "no limit", where it used to mean "always plain".

Bounded now: `comp.code-block.syntax.max-length`, the `tab-size` of the code block and the text input,
`sys.scroll-edge.blur.layers` and `comp.scroll-area.blur.layers`, the `max-lines` of the link card and the snackbar,
and the `measure` of prose, the empty state and the page header (all at least 0); `comp.marquee-text.speed` must be
above 0, as its spec already treats a speed that is not positive as unset.

Breaking for a product layer that set one of these below its bound: `tanrei build` now fails on it. No shipped value
changes.
