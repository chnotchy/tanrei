---
'@tanrei/web': patch
---

Navigation drawer: the dialog of an open collapsible modal drawer now stays over its column when the column changes
height. When the window got taller or lower, the dialog used to keep the height it opened at, so it was taller than the
window or stopped short of the column's foot. The column is now watched while the dialog is drawn, and the dialog
follows it (NVD-40).
