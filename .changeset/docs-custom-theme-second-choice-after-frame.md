---
---

docs: choosing "My theme" again on a page, with its stylesheet kept, draws the press first and puts the sheet in one frame later, as the first choice does. Before, the kept sheet went in before the frame that answers the press, and in WebKit that frame waited while every element of the page was styled again (about 600 ms on a component's page). Nothing changes in any package.
