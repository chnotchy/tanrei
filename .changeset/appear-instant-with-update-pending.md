---
'@tanrei/web': patch
---

A surface opened whole at once (drawn in place, or switched from one presentation to another) while its host has an
update pending no longer starts its entrance's transition. It was made whole only in that update, and a read of the
style before it — another component's in the same turn — started the entrance there, which the update then finished at
once: a popover crossing back from a sheet to its anchor ran its fade when anything asked it to render again in that
turn (a token written on the document's root as the sheet gave the page's scroll back). Its transitions are now held
until that update, with no read of the style.
