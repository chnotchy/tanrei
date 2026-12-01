---
'@tanrei/web': patch
---

Toolbar: an item hidden into the overflow menu no longer keeps the place it had in the line (TBR-9, TBR-18). Before, an
item that was the line's last one and was then hidden kept its `last` place on its Button. It is now placed nowhere in
the line, neither first nor last and reaching nowhere, until it is shown again. Nothing changes on screen.
