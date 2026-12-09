---
---

Releases nothing: the web package's tests take the pointer away before they read a resting look (`test/pointer-away.ts`), a timing guard refuses a resting read after a pointer action that does not, and the package's contributor notes say so.
