---
'@tanrei/web': patch
---

Code block: `comp.code-block.syntax.max-length` is now read as the number it computes to. A system or a product that
writes it as an expression (`calc(10 * 3)`, or a `var()` of a property holding one) limits highlighting exactly as the
plain number does (COD-31). Before, the block parsed the custom property's computed value, which is the text as
written: an expression read as no number, so the code was highlighted whatever its length. The value is read through
a probe's `flex-grow` and `flex-shrink`; a value that is no number still limits nothing.
