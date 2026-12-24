---
'@tanrei/web': patch
---

Divider: in a right-to-left layout, a horizontal wavy line lies on its host at every width. The wave was laid out left
to right and its SVG box mirrored (`scaleX(-1)`), and WebKit mirrors a box about the centre of the box snapped to device
pixels: at a width that is not a whole number of device pixels the whole wave stood off its host by that snapped width
less the width, up to half a device pixel (-15/64 px at 329.73 px wide, +13/64 at 250.30, none at 300 or 300.5). The
divider now lays the wave out from the right end itself, each point at the host's length less its distance from the
start and each arc turning the other way, and lays it out again when the direction changes, in the frame that draws the
change (DIV-4, DIV-15). Left to right nothing changes; no recorded fixture draws a wavy divider right to left, so no
baseline changes.
