---
'@tanrei/web': patch
---

Menu and Date-time picker (docked): a surface whose anchor has not been drawn since it opened now
waits for the anchor instead of treating it as gone, as Popover, Select and Combobox already do (POP-5). A menu opened
by script while its anchor was inside a closed dialog asked to close at once with the reason `anchor-hidden` (MNU-65),
and a menu written open inside a dialog that the page's markup writes open was put into the top layer before the
dialog was, so the dialog was drawn over it. A docked date-time picker did the same (DTM-51). The surface now stays out
of the top layer, asks nothing and takes no focus until its anchor is drawn. Then it is placed beside the anchor, above
the dialog, with any open submenus of a menu, and focus moves into it: to the menu's first item (MNU-1), or into the
picker (DTM-3). An anchor that goes once it has been drawn still closes the surface with the reason `anchor-hidden`.
The specs of the menu and the date-time picker say so.
