// Cuts an icon font file down to glyph names, in a process of its own (test/harness.ts, `iconCut()`):
//
//   node test/icon-cut-run.mjs <full font file> <cut file> <name>…
//
// The cutter (packages/tools/src/icon-font.js) shapes and cuts in HarfBuzz's WebAssembly memory, which a cut does not
// give back: one process that cut the full Material Symbols file about 160 times ran out of it ("memory access out of
// bounds"), and a test worker cuts one file for each test file it runs. A process for each cut gives it all back.
// The cut is written whole under another name, then renamed: a worker that reads it meanwhile never reads part of it.
import fs from 'node:fs';
import path from 'node:path';
import { subsetIconFont } from '../../tools/src/icon-font.js';

const [full, file, ...names] = process.argv.slice(2);
if (!full || !file || !names.length) throw new Error('usage: node test/icon-cut-run.mjs <full font file> <cut file> <name>…');
const bytes = await subsetIconFont(fs.readFileSync(full), names);
fs.mkdirSync(path.dirname(file), { recursive: true });
const partial = `${file}.${process.pid}.partial`;
fs.writeFileSync(partial, bytes);
fs.renameSync(partial, file);
