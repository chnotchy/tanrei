---
'@tanrei/web': patch
'@tanrei/react-native': patch
'@tanrei/swiftui': patch
'@tanrei/compose': patch
'@tanrei/flutter': patch
---

Tabs: the track's inset now follows the control height. `comp.tabs.track.padding` was the space step 4 whatever the
control height, so a product that set its control height to 32 drew a small row of tabs 28 high (the label's line and
4 above and below) beside small Buttons 24 high. It now gives up half of what a small row loses below the control
height's reference, as the rows' paddings do (`pad` of `sys.space.space75` over `comp.tabs.container.height.small`):
4 in the default system, as before, 2 at a control height of 32 and 6 at 40. The cupertino preset keeps the 4 it drew
at every control height; m3-like keeps no inset.
