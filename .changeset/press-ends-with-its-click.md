---
'@tanrei/web': patch
---

Popover, Select, Menu, Combobox, Tooltip and Date-time picker: a press now ends once its click has been dispatched,
not at a timer set by that click. Focus a script moved right after the click — in the next frame's callback, or in a
task of its own that ran before the timer — was still taken for the press's own (on Chromium by touch, about 7 ms after
a tap), so a close the product had declined for that press stayed declined and focus moving outside asked nothing, and
focus moved to an element that holds the anchor was not focus leaving (POP-21, MNU-5, DTM-5). Focus the press itself
moves — as it goes down, as a touch's click is dispatched, what the click's listeners do, and the focus a label gives its
field right after its click — is still the press's, so a press outside on a label still asks once.
