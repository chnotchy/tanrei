---
'@tanrei/web': patch
---

Menu and Date-time picker: focus no longer ends on the page when the menu or a docked picker closes by a press. A press
outside that landed on nothing that takes focus closed the surface as it went down, gave focus back to the anchor, and
then took it from there to the page. In WebKit on macOS, a press on the anchor, which focuses no button there, took
focus to the page before the product closed the surface, which then found focus outside itself and left it there. Focus
now goes back to the anchor (for a menu) or to the element that had it as the picker opened, as a popover's goes back
to its opener: focus that is lost with the surface goes back as focus inside it does. A press that lands on another
focusable element, such as a field, still leaves focus there. The specs of the two components say so (MNU-1, DTM-4).
