---
'@tanrei/web': patch
---

Menu: opening a submenu in a menu placed against its anchor no longer raises "ResizeObserver loop completed with
undelivered notifications" (WebKit reports it as a page error, "Script error."). This happened in every engine, in the
frame the submenu opened, whether it was open from the first frame or opened later. When the submenu opened, the
overlay's follow loop started watching the submenu's row and surface. It did that by letting go of everything its
resize observer watched and observing it all again, the page's root element included, inside a resize report. A frame
skips a new observation that lies no deeper than the boxes it has already reported, so the root element was left
undelivered. The follow loop now keeps what it already observes, lets go at once of what it no longer follows, and
gives a newly followed element to its observer in the next frame callback. Submenus are placed as before (MNU-2,
MNU-43, MNU-46).
