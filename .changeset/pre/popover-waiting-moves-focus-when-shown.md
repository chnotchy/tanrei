---
'@tanrei/web': patch
---

Popover: a popover that a product opens by script while its anchor is not drawn yet now moves focus in when it is
shown beside the anchor (POP-19, POP-5). Such a popover waits out of the top layer until its anchor is drawn, for
example inside a dialog that is not shown yet. It used to try to move focus as it opened. Inside a closed dialog the
popover itself was not drawn, so focus did not move at all. With the anchor in a hidden section, focus moved into the
surface and was then lost to the page as the surface left the top layer. In both cases focus never moved in once the
popover was shown. Now the element that had focus keeps it while the popover waits. When the anchor is drawn and the
popover is shown, focus moves to the element marked `autofocus` in it, or to its container. A popover mounted open
still moves no focus.
