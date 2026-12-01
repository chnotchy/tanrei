---
'@tanrei/web': patch
'@tanrei/react-native': patch
'@tanrei/swiftui': patch
'@tanrei/compose': patch
'@tanrei/flutter': patch
---

Navigation drawer: a section heading's height now follows the control height. `comp.navigation-drawer.heading.height`
was four times nine and four times seven size units (36 and 28), whatever the control height; it is now the size
ladder's medium and small step (`sys.control.height.medium`, `.small`), with no minimum target under it, since nothing
is pressed on a heading. In the default system nothing moves (36 and 28). A product that sets its control height to 32
gets headings 32 high, as the items under them, where they stayed 36. The m3-like and cupertino presets, whose control
height is 40, draw a medium heading 40 high and a small one 32 (they were 36 and 28): their baselines that show a
section heading change for that reason alone.
