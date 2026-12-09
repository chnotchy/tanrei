---
'@tanrei/web': patch
---

Breadcrumbs: an overflow button drawn without a name now records `breadcrumbsOverflowLabel` as lacking in every build,
so a product's production build lists it in `missingWords()`. Before, the word was recorded only by a check that runs in
a debug build, so a production build never listed it. The trail records it where the button is drawn, after each
render that draws it, as the toolbar and the menu bar do. A debug build's report now reads as every other missing
word's does, once per page, naming `overflow-label` and `setWords()` (BRC-10).
