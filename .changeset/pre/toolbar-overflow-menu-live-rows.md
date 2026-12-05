---
'@tanrei/web': patch
---

Toolbar: the open overflow menu now follows the hidden items it stands for. It used to be built once as it opened, so
a hidden item that the product disabled or enabled, a toggle whose selection changed (a group's `value` or `values` set
by script included), a new label or glyph, or a row of a repeated menu disabled while the menu was open still showed its
old state there. The rows are now updated in place as their items change: the menu stays open and focus stays on its
row (TBR-20, whose text now says so).
