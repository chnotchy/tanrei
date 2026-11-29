---
'@tanrei/web': patch
---

Navigation drawer: what the drawer writes on its host, its dialog and its panel changes the number of custom properties
with each write, as `setTokens()` does, so Safari no longer compares the token set value by value.
