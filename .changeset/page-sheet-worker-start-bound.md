---
"@tanrei/docs": patch
"@tanrei/studio": patch
---

studio: the page sheet's worker (`@tanrei/studio/page-sheet`) now says when it has started, and a worker that has not started within 20 seconds is given up: every request waiting on it fails, as for a worker that could not start, and the next request starts another. A worker whose script the network held and never answered used to leave its requests waiting for good, since no engine reports an error then. docs: "Apply now" on a page whose look came too late now applies the reader's own theme even when the worker the page started while it loaded never started; it used to wait for that worker forever.
