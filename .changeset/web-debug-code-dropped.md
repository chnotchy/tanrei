---
"@tanrei/web": patch
---

A production bundle now leaves out all the debug-only code, not only the report messages. esbuild puts a constant
imported from another module in place only after it has decided what code is used, so `DEBUG` (`false` in a production
build) did not remove what it guarded: `report()`'s body, the lists a check compares with and the functions only a check
calls stayed in every bundle. The build now writes a bundled form beside each guarded module and each element's module
(`dist/**/<name>.bundled.js`), with the constant written as the bare `process.env.NODE_ENV` test that the bundler
replaces while it reads the module. A browser bundler takes these forms through the package's `browser` field and the
`browser` condition of `exports` (`./components/*`, `./link`, `./steps`, `./timeline`, `./previous-next-links`).
Each element's production bundle is smaller by up to 1.7 kB gzip (median 371 bytes; the option, which reports
nothing, is unchanged), and `@tanrei/web/all` by 4.1 kB.
Unbundled pages and Node use the modules as before. What broke: `dist/primitives/debug.bundled.js` and
`dist/primitives/availability-debug(.bundled).js` are gone; a tool that reads the `browser` field or condition must
define `process.env.NODE_ENV`, as esbuild, webpack, Vite and Parcel do.
