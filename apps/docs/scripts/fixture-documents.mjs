#!/usr/bin/env node
// The web package's own fixture documents, written for the site's build: `src/fixture-documents.generated.json`
// (ignored by git, written again before every `dev`, `build`, `validate` and `test:node`).
//
// The web package's tests draw every fixture in a document of its own and take each baseline from it
// (packages/web/test/harness.ts, `fixturesDocument`). The site draws every fixture from that same document — in the
// page, on a stage of the fixtures' gallery (components/fixtures/FixtureGallery.astro), or alone in a window of it —
// so what a reader sees there is what every platform's baseline is compared with, the staging included: the width of
// a stage, the anchor a tooltip stands beside, the sample screen a drop zone wraps, the step a file upload takes in
// script. The site has no renderer of fixtures of its own.
//
// The harness is TypeScript that reads the repository relative to its own file, so it is run here, by Node, and not
// inside the site's build, which bundles the modules it runs. Each document is taken apart into what the site needs —
// its stylesheets (whole, for a window, and the staging alone, for a stage in the page), its stages, its step in
// script — and the size of each fixture's stage is read from its baseline (packages/web/snapshots/<spec>/<id>.png: a
// picture of the stage at a device pixel ratio of 2).
//
//   node scripts/fixture-documents.mjs        (needs packages/web/dist: `pnpm --filter "@tanrei/docs^..." build`, which
//                                              builds every package the docs app depends on, as test/packages-built.mjs names)
import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_COMMAND } from '../test/packages-built.mjs';

register('../test/vite-shim.mjs', import.meta.url);
const docs = fileURLToPath(new URL('../', import.meta.url));
const repo = path.resolve(docs, '../..');
const out = path.join(docs, 'src/fixture-documents.generated.json');
if (!fs.existsSync(path.join(repo, 'packages/web/dist/tokens.css'))) {
  console.error(`✖ fixture documents: packages/web/dist is missing; run \`${BUILD_COMMAND}\` first`);
  process.exit(1);
}
const { drawnUnder, fixturesDocument, loadSpec } = await import('../../../packages/web/test/harness.ts');

/** The asset addresses the document is written with; none is kept (the fixtures page loads the site's own). */
const NONE = { font: 'about:blank', tokens: 'about:blank', system: () => 'about:blank', icons: () => 'about:blank', bundle: 'about:blank' };

/** A document taken apart: its head's stylesheets, the element that holds the stages, each stage, the step in script. */
function parts(html) {
  const head = html.slice(0, html.indexOf('</head>'));
  // The staging carries whole stylesheets of the package (icons.css, prose.css…) with their comments, and a comment
  // holds markup as an example (`<span class="tanrei-icon">my_arrow</span>`): the page is written without them, so
  // that what reads the page's markup — the icon font's test, a search index — reads only what is drawn.
  const styles = (head.match(/<style>[\s\S]*?<\/style>/g) ?? [])
    .map((style) => style.slice('<style>'.length, -'</style>'.length).replace(/\/\*[\s\S]*?\*\//g, ''))
    .join('\n');
  const page = /<body>[^<]*<div class="stages">/.test(html);
  const open = page ? '<div class="stages">' : '<main>';
  const from = html.indexOf(open) + open.length;
  const to = html.lastIndexOf(page ? '</div><script' : '</main>');
  // Stages are written one to a line; a stage's own markup never begins a line with another stage.
  const stages = html
    .slice(from, to)
    .split(/\n(?=<div class="stage" )/)
    .map((stage) => stage.trim())
    .map((stage) => ({ id: /^<div class="stage" data-fixture="([^"]+)"/.exec(stage)?.[1], html: stage }))
    .filter((stage) => stage.id);
  const after = /<script type="module">\s*(const after = [\s\S]*?)<\/script>/.exec(html.slice(to))?.[1];
  return { styles, page, stages, after };
}

/** Each stylesheet the web package ships, as a document carries it: without its comments. */
const SHEETS = fs
  .readdirSync(path.join(repo, 'packages/web/dist'))
  .filter((name) => name.endsWith('.css'))
  .map((name) => ({ name, text: fs.readFileSync(path.join(repo, 'packages/web/dist', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }))
  .filter((sheet) => sheet.text.trim());

/**
 * The staging alone: the document's rules less every stylesheet of the package it carries whole (`sheets`), which a
 * page of the site loads once, in the site's own layers, as a product's page loads them. What is left is the stage's
 * own rules and the component's staging — a stage's width, its anchor's place, the sample a drop zone wraps.
 */
function stagingOf(styles) {
  let staging = styles;
  const sheets = [];
  for (const sheet of SHEETS) {
    if (!staging.includes(sheet.text)) continue;
    staging = staging.split(sheet.text).join('');
    sheets.push(sheet.name);
  }
  return { staging: staging.replace(/\n\s*\n/g, '\n').trim(), sheets };
}

/**
 * The step in script, taken apart for a page that draws its stages one at a time: the step's own source and the
 * fixtures it reads, each as the document writes it (the source with `</script` escaped, the fixtures with every `<`).
 */
function stepOf(after) {
  if (!after) return undefined;
  const found = /^const after = ([\s\S]*?);\s*const fixtures = ([\s\S]*?);\s*await customElements\.whenDefined\(/.exec(after);
  if (!found) throw new Error('the step in script is not written as the harness writes it');
  return { source: found[1], fixtures: found[2] };
}

/**
 * The stages that stand for a whole window: those a rule of the staging sizes by the window (`inline-size: 100vw` — a
 * responsive drawer reads the window's width). A page draws each in a window of its own, never in its column. A rule's
 * selector is read in the forms the staging writes it — `.stage:has(> tag[attr])`, `.stage > tag[attr]` — and a rule of
 * another form stops the build, so that a new one is decided and not missed.
 */
function windowedOf(staging, stages) {
  const windowed = new Set();
  for (const [, selectors, declarations] of staging.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/\b\d*\.?\d+(vw|vh|dvh|svh|lvh|vmin|vmax)\b/.test(declarations)) continue;
    for (const selector of selectors.split(',').map((each) => each.trim())) {
      const form = /^\.stage(?::has\(>\s*|\s*>\s*)([a-z][a-z0-9-]*)((?:\[[a-z-]+(?:='[^']*')?\])*)\)?$/.exec(selector);
      if (!form) throw new Error(`a rule of the staging sizes by the window in a form this script does not read: ${selector}`);
      const [, tag, attributes] = form;
      const wanted = [...attributes.matchAll(/\[([a-z-]+)(?:='([^']*)')?\]/g)];
      for (const stage of stages) {
        const head = new RegExp(`^<div class="stage"[^>]*>\\s*<${tag}((?:\\s+[^\\s=>]+(?:="[^"]*")?)*)\\s*>`).exec(stage.html);
        if (!head) continue;
        const has = new Map([...head[1].matchAll(/\s+([^\s=>]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] ?? '']));
        if (wanted.every(([, name, value]) => has.has(name) && (value === undefined || has.get(name) === value))) windowed.add(stage.id);
      }
    }
  }
  return [...windowed];
}

/**
 * The size of a fixture's stage in CSS pixels, read from its baseline's IHDR chunk; nothing where it has none. The
 * baseline is taken at a device pixel ratio of 2, so a stage of a fractional height (a line of text is 20.5 px tall in a
 * face) is that height in half pixels: rounded to a whole pixel, the room its stage holds before it is drawn would be
 * half a pixel off what it is drawn at, and the page around it would move by that pixel when it is.
 */
function baseline(spec, id) {
  const file = path.join(repo, 'packages/web/snapshots', spec, `${id}.png`);
  if (!fs.existsSync(file)) return undefined;
  const header = Buffer.alloc(24);
  const fd = fs.openSync(file, 'r');
  try {
    fs.readSync(fd, header, 0, 24, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (header.toString('ascii', 12, 16) !== 'IHDR') return undefined;
  return { width: header.readUInt32BE(16) / 2, height: header.readUInt32BE(20) / 2 };
}

const documents = {};
const failed = [];
for (const file of fs.readdirSync(path.join(repo, 'specs')).filter((name) => name.endsWith('.spec.json')).sort()) {
  const name = file.slice(0, -'.spec.json'.length);
  try {
    const spec = loadSpec(name);
    if (!spec.platforms?.web || spec.platforms.web.status === 'planned') continue;
    const document = parts(await fixturesDocument(spec, { assets: NONE }));
    const staged = stagingOf(document.styles);
    // The system the stages are drawn under: a component that lives in a layer is drawn under that layer's system.
    const { system } = drawnUnder(spec, {});
    documents[name] = { ...document, ...staged, ...(system ? { system } : {}), step: stepOf(document.after), windowed: windowedOf(staged.staging, document.stages), sizes: Object.fromEntries(document.stages.map((stage) => [stage.id, baseline(name, stage.id)]).filter(([, size]) => size)) };
  } catch (error) {
    failed.push(`${name}: ${String(error).split('\n')[0]}`);
  }
}
fs.writeFileSync(out, JSON.stringify(documents));
console.log(`✔ fixture documents: ${path.relative(docs, out)} (${Object.keys(documents).length} components)`);
for (const line of failed) console.warn(`  not written: ${line}`);
