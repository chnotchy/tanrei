---
'@tanrei/web': patch
---

Calendar: a year view first drawn where it is not laid out now opens scrolled as CAL-7 says once it is shown, with the
displayed year's row third in view. This covers a calendar in a dialog that is not open yet, and a Date and time picker
that opens in the page's first frame. Before, the list had rows of no height to scroll by, so it stayed at its top.
Focus then scrolled the year into view wherever it fell, which was the fourth row in a picker written open in a page's
markup. The list is watched until it has a size, and scrolled before that frame is painted.
