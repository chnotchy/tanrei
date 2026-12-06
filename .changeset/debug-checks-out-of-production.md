---
'@tanrei/web': patch
---

Smaller production bundles, with nothing else changed: checks that only report in a debug build no longer leave their
work in a production build. The toolbar's content check, the menu's radio-item and link checks, the keyboard shortcut's
chord check, the button's name and type checks, the address check of every control that can be a link, the tooltip's
wait and offset checks and the date-time picker's value-form names are now guarded whole by the debug constant, where
before only their messages were. A production build no longer parses a control's `href` again after each update, asks
for a frame after a toolbar's first update, or reads a button's drawn text for a report it will not make. Bundled alone
and compressed with gzip -9, the toolbar is 652 bytes smaller, the date-time picker 516, the button 196, and
`@tanrei/web/all` 949; 46 of the 95 measured bundles shrink and none grows. Debug builds report as before.
