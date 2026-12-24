---
---

docs: "Apply now" on a page whose look came too late now applies the reader's own theme even when the page's own attempt at its stylesheet fails after the press. A page like that computes the sheet in the background, only to keep it for the next page. A press made meanwhile used to wait for that attempt and take its outcome as its own, so if the worker failed (its script could not be had while the page loaded), the press did nothing and the page stayed in the default system. Now a call made while the sheet is being put in place runs again once that attempt has ended: it uses the sheet kept, or starts the worker again. Nothing changes in any package.
