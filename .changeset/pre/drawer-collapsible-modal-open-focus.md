---
'@tanrei/web': patch
---

Navigation drawer: a collapsible modal drawer that opens while a group is open now gives focus to the selected
destination and keeps it in view. The drawer tells its rows that it is expanded in the update that opens it, and those
rows draw that a moment later. Focus used to be given before then. A destination inside the group was not drawn yet, so
focus went to the dialog itself. A destination after the group was focused where the column had placed it, and the
group's rows then pushed it out of the items' view as they unfolded. Focus now waits for the rows to draw, and the
focused row stays wholly in view while the groups unfold (NVD-19, NVD-57).
