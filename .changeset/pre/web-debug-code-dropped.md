---
"@tanrei/web": patch
---

A production bundle now leaves out all the debug-only code, not only the report messages. esbuild puts a constant
imported from another module in place only after it has decided what code is used, so `DEBUG` (`false` in a production
build) did not remove what it guarded: `report()`'s body, the lists a check compares with and the functions only a check
calls stayed in every bundle. The build now writes a bundled form of each guarded module and each element's module
(`dist/bundled/<its path>`), with the constant written as the bare `process.env.NODE_ENV` test that the bundler
replaces while it reads the module. A browser bundler takes these forms through the package's `browser` field and the
`browser` condition of `exports` (`./components/*`, `./link`, `./steps`, `./timeline`, `./previous-next-links`).
The code block's and the copy button's reports, which were not guarded, are now, and debug-only code that followed an
`if (!DEBUG) return;` (the page header, the tree view, the drop zone and the reporting helpers) is now inside the guard,
which esbuild can leave out. Each element's production bundle is smaller by up to 1.8 kB gzip (median 394 bytes; the
option, which reports nothing, is unchanged), and `@tanrei/web/all` by 5.2 kB. Unbundled pages and Node use the modules
as before. The size-transition bundle's budget goes back to 11218 bytes (it measures 11151): the 44 bytes it was
raised by for holding a motion at its start through a frame drawn late now fit within it. What broke: `dist/primitives/debug.bundled.js` and `dist/primitives/availability-debug(.bundled).js` are
gone; a tool that reads the `browser` field or condition must define `process.env.NODE_ENV`, as esbuild, webpack, Vite
and Parcel do.
