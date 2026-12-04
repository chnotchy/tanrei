---
'@tanrei/web': patch
---

Toolbar: focus given back to the overflow button as its menu closes now makes that button the Tab stop (TBR-10,
TBR-24). The toolbar heard focus on its host, where a move between two elements of its own shadow root, such as from a
menu row to the overflow button, never arrives. Where the press that opened the menu gave the button no focus (WebKit),
the stop stayed on the item focused before, so the toolbar had two Tab stops. It now hears focus inside its shadow
root.
