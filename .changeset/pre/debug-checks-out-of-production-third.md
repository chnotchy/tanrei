---
'@tanrei/web': patch
---

Smaller production bundles, with nothing else changed: ten more checks that only report in a debug build no longer
leave their reads and loops in a production build. Bundled alone and compressed with gzip -9, the image preview is 75
bytes smaller, the skeleton 69, the split view 60, the breadcrumbs 56, the tab view 35, the marquee text 31, the button
with menu 30, the tabs 29, the button group 20, the pagination 16, the scroll area 12, the date-time picker 10, and
`@tanrei/web/all` 423. Debug builds report as before.
