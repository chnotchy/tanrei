---
'@tanrei/web': patch
---

Every pressable control: a press no longer has the browser style the page in its pointerdown. The pressed feedback and
the press-hold a press reads from the cascade are kept for the scope they were read in (the root, or the nearest
element that carries `data-tanrei-system` or an inline `--tanrei-` token), and the next press there uses them while
nothing that could change them has changed: an attribute of the root or the body, a system or an inline token put on
an element, a stylesheet put in, taken out or rewritten — a change made in the same task as the press included. A kept
answer is read again in the read phase of the press's first frame and corrected there, so a switch nothing watches (a
class that brings a rule in, an adopted stylesheet) is still drawn in that first frame. A press that ends before that
frame (Enter on a button that opens a menu and takes focus into it) ends there, held for the press-hold of its own
control, never for the one kept from another control of the scope. On a docs page in CI's WebKit the read cost 10 to
17 ms of every press.

Glyphs: a host that renders again while its glyphs are not laid out (a list in a closed panel, following another
list's selection) no longer lays the page out to read them; the observer decides them once they are laid out.

Tabs: a press on a control elsewhere on the page no longer has each row of tabs read its box in the click (the hit area
beside a short row yields to a control before it measures anything).
