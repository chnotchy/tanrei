---
---

The link fetcher's tests that check a connection was closed (an answer that never comes, one that drips, one without end, and the head read without its body) now wait for the server's end of the connection to close, instead of waiting 50 to 150 ms and then looking. The fetcher closes its end before it answers, but the server hears of it only a few turns of the event loop later, and a process that loses the processor for longer than the wait reaches its timer first: on a machine with a load of about 21 the head test failed once with "the connection was closed at the head's end". Nothing changes in any package.
