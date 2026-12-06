---
---

The link fetcher's tests that check a connection was closed now look at the fetcher's own end first, the moment it answers: a fetcher that left its connection open used to keep the test process alive until the runner cancelled the whole file, and now fails that test at once with the address. The two tests of a request's time (an answer that never comes, one that drips) hold the fetcher's timers, so they show the request abandoned when its time has passed and not before, with no bound on how long the run took; the head test shows its answer came while the body was still on its way from the server's unfinished answer, not from a duration. Nothing changes in any package.
