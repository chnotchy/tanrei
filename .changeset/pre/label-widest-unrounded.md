---
'@tanrei/web': patch
---

An outlined field whose floating label wraps (`tanrei-text-input`, and the fields built on the field trigger: select,
combobox, number input, color input) now opens the gap in its outline to the full notch-padding after the label's widest
line in Chromium. The line's width was divided by the copy's box over its computed width, which Chromium serializes to
six significant digits, so an unscaled label read as scaled by a hair over 1 and the gap was laid out one layout unit
(1/64 px) short. A box that agrees with its computed width is now taken as unscaled, and a scaled one is measured against
the width its resize observer reported, which is not rounded.
