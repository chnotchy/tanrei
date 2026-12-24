---
---

Nothing ships: `pnpm validate` now checks that every token renamed in `design/figma/renames.json` has its old name in
`docs/governance/retired-terms.json`, so a rename cannot leave its old name free for hand-written files to keep using.
A rename that only adds a step (`gap` → `gap/medium`) leaves the old name as the family's name, and a name a later
rename reuses is living. The navigation drawer's density token names, the focus indicator's `ring-width` and
`ring-gap`, the button's `padding-inline` steps and a collapsed drawer cell's `padding-inline` are listed as retired.
