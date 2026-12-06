---
---

The web and React lint scripts ask oxlint for its default report, so a clean run always ends with how many files it inspected. Under an AI agent (oxlint 1.95 does so when `AI_AGENT` or `CLAUDECODE` is set) oxlint otherwise switches to a compact report that prints nothing at all on success, so a clean run could not be told from one that inspected no files. A run that selects no files still fails with exit code 1, as before.
