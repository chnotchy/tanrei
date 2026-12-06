---
---

The docs site's node tests now fail, naming the file and line, on an `import()` or `require()` whose specifier is computed when it runs in any file the built-site staleness check reads, since that check cannot follow one; no published package changes.
