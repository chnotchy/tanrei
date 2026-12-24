---
'@tanrei/web': patch
---

Toolbar: the Tab stop stays where it moved when the item it was on comes back (TBR-10). When the overflow button that
was the Tab stop went away because no item was hidden any more, the stop moved to the first item; once the toolbar was
short enough to hide items again, the overflow button took it back, so a change of layout that was undone moved where
Tab enters the toolbar. An item that was the stop and was disabled, then enabled again, did the same. As in the
WAI-ARIA roving tabindex, the stop now moves with focus, and to another item only while the one it is on cannot hold
it. The spec says so in TBR-10.
