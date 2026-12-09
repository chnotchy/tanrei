---
'@tanrei/web': patch
---

In Firefox, an image preview, a menu or a popover closed at the end of a long task plays its exit again. Firefox cancels
an entrance's transitions once they have ended, so a surface closed from rest was taken for one turned round in the
middle of its entrance, and its exit was left to the engine instead of being played from the next frame. Firefox can
date the first frame after a long task from early in that task: the exit stood at its start in that frame and was over
in the next, with no frame of its fade between. An entrance that played to its end now counts as over, whatever the
engine has done with its transitions since.
