---
'@tanrei/web': patch
---

Pagination: a page of one digit stands in a square at every control height. `comp.pagination.container.padding-inline`
was 8 at every height, so at a control height of 32 a small item (24 high) drew a one-digit number 25 wide. The padding
is now derived from the small height, as a button's padding follows its own: it gives up half of what a small item loses
below the control height's reference and is never more than `space100`. It is 8 at the default control height of 36
and at 40, so nothing moves there, and 6 at 32, where a one-digit small item is 24 by 24. The web baselines of the
pagination fixtures drawn at a control height of 32 change, and are recorded with the record-baselines workflow.
