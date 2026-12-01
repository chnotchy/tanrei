---
'@tanrei/web': patch
---

Select, Combobox and Popover: a surface whose anchor has not been drawn since it opened now waits for the anchor
instead of treating it as gone. A select or a combobox written open inside a dialog that the page's markup writes open
used to close its list at load: its container had no box until the dialog was shown, and that read as a container out
of sight (SEL-24, SEL-27, CMB-22). A popover in the same place stayed open, but it went into the top layer before the
dialog did and was drawn under it. The surface now stays out of the top layer, and hears no Escape, press outside or
focus leaving, until its anchor is drawn and in sight. Then it is placed beside the anchor, above the dialog, and plays
its entrance. An anchor that goes once it has been drawn still closes the surface with the reason `anchor-hidden`
(POP-5). The specs of the three components say so.
