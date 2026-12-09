---
'@tanrei/web': patch
---

A select's or a combobox's list closed at the end of a long task fades the option that was active back to its resting
colors from the first frame drawn after that task, with the list's own exit. Closing takes the active option away, and
the colors of its focused state, begun in the closing task, were left to the engine: in the first frame after the task
they were still waiting for a start time, in Chromium, Firefox and WebKit alike, so each engine dated them as it would
rather than from the frame that first draws them.
