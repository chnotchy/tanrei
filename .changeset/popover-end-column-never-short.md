---
'@tanrei/web': patch
---

Popover: with the actions at their own widths (`actions-arrangement: end`), a column of actions is no longer drawn a
fraction of a pixel narrower than its widest action. Before, in Firefox, a label that turned the actions to a column
could wrap to two lines for one frame. Firefox reports the action's width a rounding error short (207.04998779 for an
action laid out at 207.05 px). The column's width has a percentage in it, so Firefox rounded the value down to the
unit below its 1/60 px layout unit. The popover now rounds the width it writes up to 1/64 px. That value is exact in
binary and equals the layout unit of Chromium and WebKit, so their widths stay as they are, and in Firefox the column
rounds down to the width that was laid out (POP-15).
