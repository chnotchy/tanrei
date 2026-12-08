---
'@tanrei/web': patch
---

Menu and select: the press each answers as it comes down — a menu's press on the uncovered part of a surface, which
closes the submenu over it and activates nothing (MNU-47), and a select's mouse press on its container, which opens or
closes the list (SEL-23) — is now held until its click by one shared piece (`PressUntilClick`), or, where no click comes,
until the task after the press ends, as before. Two edges change. A select taken out of the document in the middle of
such a press lets it go there, as the menu already did, so the first click after it is put back is answered. And in both,
a new press that comes before the last one's wait has run is held on its own; before, that wait could end it and let its
click through. The select no longer adds a pair of window listeners for each mouse press and takes them off at its
release: it hears the release through the listeners it keeps from its connection, as the menu does.
