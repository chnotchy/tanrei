---
'@tanrei/web': patch
---

Tabs: a strip that scrolls is no longer a Tab stop of its own in Firefox, which makes every scroll container without a
tabindex one, before the tabs it holds. Tab from before the row lands on the selected tab, and Shift+Tab from it leaves
the row (TAB-12). A tabindex kept on the strip would make it a focusable element with no role inside the tab list, so
the strip carries `tabindex="-1"` only while a Tab key moves focus.
