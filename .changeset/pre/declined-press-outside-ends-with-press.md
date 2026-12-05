---
'@tanrei/web': patch
---

Popover, Select, Menu, Combobox and Tooltip: a close asked for by a press outside that the product declined now ends
when that press has been handled, not at the person's next press or key. Until then, focus a script moved outside
afterwards (a product moving focus to another field, assistive technology moving it) did not ask the surface to close;
it now asks, with the reason focus-out (POP-21). The press itself still asks once, also when it moves focus outside
(by touch, after the finger lifts, as its click is dispatched).
