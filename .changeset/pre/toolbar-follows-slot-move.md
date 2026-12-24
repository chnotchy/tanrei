---
'@tanrei/web': patch
---

Toolbar: a floating or inline toolbar that a product gives to another slot of its own shadow root now fits the room it
has there, in the frame it moves. Before, a toolbar moved from a narrow slot to a wide one kept the items it had hidden
into the overflow menu, and its narrow length, until something else changed its size. It learned of the boxes that
hold it only from a resize report of a length along its axis, and such a move changes none: the box it leaves changes
only its height, the boxes it enters are not watched yet, and its container keeps its length while it shows the same
items. The toolbar now hears a change of its own `slot` attribute, and a box that held it reported by its other length
alone makes it read the boxes that hold it again; where those are no longer the ones it watches, it decides what is
shown again and watches the new ones (TBR-18, TBR-19).
