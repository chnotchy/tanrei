// Writes into dist/, beside the compiler's modules: the generated token stylesheets (the default system's, and each
// shipped system's under dist/systems/ with its components manifest and theme colors), the page's stylesheets (base,
// text, prose, link, code, steps, timeline and the other light-DOM sheets, and tanrei.css, which holds them all), the
// light-DOM stylesheets' text into their elements' modules, an entry per shipped system and `all`, each system's
// elements' manifest,
// the self-contained bundle (Lit included) for <script type="module"> use, demos and the test harness, and the files of
// `@tanrei/web/links/node` — and minifies the `css` templates of the compiler's modules. It runs in `pnpm build` after
// scripts/clean.js has removed dist/ and the compiler has written its modules there, so nothing it writes needs to
// clear an earlier build's files first.
import fs from 'node:fs';
import path from 'node:path';
import { build, transformSync } from 'esbuild';
import { allStylesheets } from './stylesheets.js';
import { writeThirdPartyLicenses } from '../../tools/src/third-party.js';
import { declarations, resolved, tokensIn, writeConditions } from './conditions.js';
import { DEFAULT_SYSTEM, bundleSource, entryFiles, readManifests, systemElements } from './entries.js';
import { CONFIG } from '@tanrei/tokens-build/config';
import { themeColors } from '@tanrei/tokens-build/emit/resolved';
import { cssLiteralsPlugin, minifyCssLiterals } from './css-literals.js';
import { sourceSideEffectsPlugin } from './source-side-effects.js';
import { writeBundledForms } from './bundled-forms.js';
import { fileSelectors } from './filed-selectors.js';

fs.mkdirSync('dist', { recursive: true });
// Letter-spacing follows the script of the text (src/styles/script-tracking.ts): one source, shared with the
// components' shadow styles. A light-DOM stylesheet writes a `script-tracking` mark where the rules go, and every
// stylesheet is read through `sheet()`, which writes them in place. Reduced motion likewise (MOT-6,
// src/styles/motion.ts): a light-DOM stylesheet writes its reduced form under `prefers-reduced-motion` alone, and
// `sheet()` writes it again under the root's `--tanrei-motion`, which `data-tanrei-motion="reduce"` sets too.
const { writeScriptTracking } = await import('../dist/styles/script-tracking.js');
const { writeReducedMotion } = await import('../dist/styles/motion.js');
const sheet = (file) => writeReducedMotion(writeScriptTracking(fs.readFileSync(file, 'utf8')));
// dist/tokens.css is the generated tokens, and nothing else. It registers no custom property: one registered name in
// a document makes every transition that starts on a page of ten thousand tokens dear (src/styles/registered-properties.ts),
// and this is the sheet every page loads.
fs.copyFileSync('src/generated/tokens.css', 'dist/tokens.css');
fs.writeFileSync('dist/text.css', sheet('src/styles/text.css'));
// The callout before its element is defined (CLO-13, CLO-22): the box its server-rendered content keeps a place in.
fs.writeFileSync('dist/callout.css', sheet('src/components/callout/callout.css'));
// The avatar before its element is defined: below, where the counted rules are written.
// The empty state before its element is defined (EMP-1, EMP-2): the place its server-rendered words keep.
fs.writeFileSync('dist/empty-state.css', sheet('src/components/empty-state/empty-state.css'));
// The menu drawn in place before its elements are defined (MNU-19's verify): the block size its surface will have.
// It, the menubar's and the cloak are written with every selector filed under the element it styles
// (scripts/filed-selectors.js): a page loads them whole, and a rule an engine cannot file is tried on every element.
fs.writeFileSync('dist/menu.css', fileSelectors(fs.readFileSync('src/components/menu/menu.css', 'utf8'), 'menu.css'));
fs.copyFileSync('src/components/keyboard-shortcut/keyboard-shortcut.css', 'dist/keyboard-shortcut.css');
// The menubar before its elements are defined, and where script does not run (MBR-45): its link items, as links that work.
fs.writeFileSync('dist/menubar.css', fileSelectors(fs.readFileSync('src/components/menubar/menubar.css', 'utf8'), 'menubar.css'));
// The app bar before its element is defined (APB-34): the block size it will have, so the page under it does not move.
fs.copyFileSync('src/components/app-bar/app-bar.css', 'dist/app-bar.css');
// Prose leaves alone what is inside a Tanrei element (PRS-16): the stylesheet's source names the opt-out class, and the
// tag names of every element this package defines are written beside it here, from the generated manifest — so a new
// component is an island without anyone editing a list (src/styles/prose.test.ts holds the two together).
const NOT_PROSE = ':where(.tanrei-not-prose)';
const tags = JSON.parse(fs.readFileSync('custom-elements.json', 'utf8'))
  .modules.flatMap((module) => module.declarations ?? [])
  .map((declaration) => declaration.tagName)
  .filter(Boolean)
  .sort();
// The cloak (`@tanrei/web/cloak.css`, opt in; src/styles/cloak.css) hides every element this package defines until it
// is defined: the names are written in place of the `tanrei-elements` mark, from the same manifest, each in a selector
// of its own (`:where(<name>:not(:defined))`, which an engine files under the name), so a new component is cloaked
// without anyone editing a list. scripts/stylesheets.js keeps it out of tanrei.css.
const CLOAK_ELEMENTS = ':where(tanrei-elements:not(:defined))';
// Its reduced form (a carousel that draws no playback control) is written again under the root's style query, as every
// light-DOM stylesheet's is (`writeReducedMotion()`).
const cloakSource = writeReducedMotion(fs.readFileSync('src/styles/cloak.css', 'utf8'));
if (cloakSource.split(CLOAK_ELEMENTS).length !== 2) throw new Error(`cloak.css: expected one ${CLOAK_ELEMENTS} to write the element names into`);
// An attribute whose number gives a size — a multi-line input's fewest rows (`min-rows`), an avatar group's `max` and
// `total` — is counted where the browser does not read an attribute as a number: each rule that names `tanrei-count` is
// written once for each whole count from 1 to COUNTED (a count beyond it is held as the element's default, never
// higher than it is drawn), as code.css counts a code block's `max-lines` (src/components/code-block/code-block.before.ts).
const COUNTED = 50;
const COUNT = /^ *[^\n{}]*tanrei-count[^\n{}]*\{[^{}]*\}\n/gm;
const counted = (source, file) => {
  const rules = source.match(COUNT) ?? [];
  if (!rules.length) throw new Error(`${file}: expected a rule naming tanrei-count to write the counts into`);
  return source.replace(COUNT, (rule) => Array.from({ length: COUNTED }, (_, index) => rule.replaceAll('tanrei-count', String(index + 1))).join(''));
};
// The avatar before its element is defined (AVT-1, AVT-16): the box it will have, so a page of avatars does not move;
// a group's overflow box is counted by its `max` and its `total`.
fs.writeFileSync('dist/avatar.css', counted(fs.readFileSync('src/components/avatar/avatar.css', 'utf8'), 'avatar.css'));
const cloakCounted = counted(cloakSource, 'cloak.css');
fs.writeFileSync('dist/cloak.css', fileSelectors(cloakCounted.replace(CLOAK_ELEMENTS, [...new Set(tags)].map((tag) => `:where(${tag}:not(:defined))`).join(',\n  ')), 'cloak.css'));
// The corner-smoothing rule is one source (src/styles/shape.ts, shared by the components' shadow styles); for a
// light-DOM box it is the same text as a stylesheet.
const { SHAPE_CSS } = await import('../dist/styles/shape.js');
// An element that draws in the light DOM settles as one with a shadow root does (MOT-3, src/primitives/element.ts):
// its rules are the document's, so the rule that starts no transition in it while it settles is written at the end of
// its stylesheet here, from the one source (`settleRule()`, src/styles/motion.ts) — into the page's copy and the
// element's own alike.
const { settleRule } = await import('../dist/styles/motion.js');
const settled = (tag, source) => `${source.trimEnd()}\n/* MOT-3: nothing in the element starts a transition while it settles (src/styles/motion.ts). */\n${settleRule(tag)}\n`;
// A stylesheet that draws a glyph of the icon set in a generated box names the box's size and leaves the optical-size
// axis to the one source that writes it (src/styles/icons.ts): the condition and the axes are written in place here.
const { writeGlyphAxes } = await import('../dist/styles/icons.js');
// The link (specs/link.spec.json) is a class on the product's anchor: its stylesheet is one parent rule, and the rules
// between its two `link:rules` marks are written twice — into dist/link.css as they are, and into dist/prose.css under
// prose's own anchors (PRS-16, PRS-17), so rendered Markdown needs no class and the two can never differ. The corners
// are the shared rule, written for the anchor in place of the `link:shape` mark (the anchor carries the radius token).
const between = (text, name) => {
  const [start, end] = [`/* ${name} */`, `/* ${name}:end */`];
  if (!text.includes(start) || !text.includes(end)) throw new Error(`${name.split(':')[0]}.css: the mark "${name}" is missing`);
  return text.slice(text.indexOf(start) + start.length, text.indexOf(end));
};
const LINK_SHAPE = '/* link:shape */';
const linkSource = writeGlyphAxes(sheet('src/styles/link.css'));
if (!linkSource.includes(LINK_SHAPE)) throw new Error('link.css: nowhere to write the corner rule');
const link = linkSource.replace(LINK_SHAPE, SHAPE_CSS.replaceAll(':where([data-tanrei-shape])', '&').replaceAll('[data-tanrei-shape]', '&').replace(/^/gm, '    ').trimStart());
fs.writeFileSync('dist/link.css', link);
const LINK_RULES = '/* link:rules */';
// A rule that begins `:where(a, b, c)` — a list of names: tags, classes, attributes — is written once per name,
// `:where(a)…, :where(b)…, :where(c)…`: the same elements at the same (zero) specificity, in the one form every engine
// files under the name, so that it is tried on the elements of that name and not on every element of the document. A
// list that holds anything else (a pseudo-class alone, a combinator) is left as it is: src/styles/prose.test.ts counts
// the rules that are tried on every element, and src/styles/prose.perf.test.ts measures what they cost.
const parts = (list) => {
  const out = [''];
  let depth = 0;
  for (const char of list) {
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth -= 1;
    if (char === ',' && depth === 0) out.push('');
    else out[out.length - 1] += char;
  }
  return out.map((part) => part.trim());
};
const NAMED = /^(?:[a-z][\w-]*|\.[\w-]+|\[[\w-]+(?:[~|^$*]?=[^\]]*)?\])(?:\.[\w-]+|\[[^\]]*\]|:(?:has|not|where|is)\((?:[^()]|\([^()]*\))*\)|:[\w-]+)*$/;
const byName = (text) =>
  text.replace(/^( +):where\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)(.*?)( \{|,)$/gm, (line, indent, list, rest, end) => {
    const names = parts(list);
    return names.length > 1 && names.every((name) => NAMED.test(name)) ? `${indent}${names.map((name) => `:where(${name})${rest}`).join(', ')}${end}` : line;
  });
const prose = writeGlyphAxes(sheet('src/styles/prose.css'));
if (!prose.includes(NOT_PROSE) || !tags.length) throw new Error('prose.css: nothing to write the Tanrei tag names into, or no tag names');
if (!prose.includes(LINK_RULES)) throw new Error('prose.css: nowhere to write the link\'s rules');
// Code (specs/inline-code.spec.json, specs/code-block.spec.json). code.css holds inline code — a class
// on the product's `code`, one parent rule, as the link is — and the build adds the code block's light-DOM rules to it
// (src/components/code-block/code-block.light.ts, which the element adopts too). Into dist/prose.css go inline code's
// rules, under every `code` that is prose's own and not in a `pre`, with what an ancestor chooses for the runs inside
// it; and the look of a bare `pre`. The corners are the shared rule, written in place of the `code:shape` mark.
const CODE_SHAPE = '/* code:shape */';
const CODE_RULES = '/* code:rules */';
const CODE_BLOCK = '/* code:block */';
const codeSource = sheet('src/styles/code.css');
if (!codeSource.includes(CODE_SHAPE)) throw new Error('code.css: nowhere to write the corner rule');
const { CODE_BLOCK_CSS, bareBlockCss, SYNTAX_ROLES } = await import('../dist/components/code-block/code-block.light.js');
// A block that is not upgraded: rules of code.css alone, which the element does not carry.
const { CODE_BLOCK_BEFORE_CSS } = await import('../dist/components/code-block/code-block.before.js');
// The syntax roles are the values of a token axis (comp.code-block.syntax): the rules of code.css are one
// per role the generated tokens name. The element's list is held to that axis here — a role added to the tokens, or
// taken from them, stops the build until the list follows.
const syntaxAxis = [...new Set([...fs.readFileSync('src/generated/tokens.css', 'utf8').matchAll(/--tanrei-comp-code-block-syntax-color-([a-z0-9-]+):/g)].map((match) => match[1]))].sort();
if (syntaxAxis.join(' ') !== [...SYNTAX_ROLES].sort().join(' ')) throw new Error(`code.css: the syntax roles of the generated tokens (${syntaxAxis.join(', ')}) are not the element's (${[...SYNTAX_ROLES].sort().join(', ')}): src/components/code-block/code-block.light.ts`);
const code = codeSource.replace(CODE_SHAPE, SHAPE_CSS.replaceAll(':where([data-tanrei-shape])', '&').replaceAll('[data-tanrei-shape]', '&').replace(/^/gm, '    ').trimStart());
fs.writeFileSync('dist/code.css', `${code}\n/* The code block: a block that is not upgraded, drawn where the element will draw it; then the lines and the runs (src/components/code-block/code-block.before.ts, code-block.light.ts). */\n${CODE_BLOCK_BEFORE_CSS}${CODE_BLOCK_CSS}`);
if (!prose.includes(CODE_RULES) || !prose.includes(CODE_BLOCK)) throw new Error('prose.css: nowhere to write the code rules');
const withCode = (text) =>
  text
    .replace(CODE_RULES, between(code, 'code:rules').replace(/^/gm, '  ').trim())
    .replace(CODE_BLOCK, bareBlockCss().replace(/^/gm, '      ').trim());
fs.writeFileSync(
  'dist/prose.css',
  `${withCode(byName(prose).replaceAll(NOT_PROSE, ['.tanrei-not-prose', ...new Set(tags)].map((name) => `:where(${name})`).join(', ')).replace(LINK_RULES, between(link, 'link:rules').replace(/^/gm, '  ').trim()))}\n@layer tanrei.components {\n  ${between(link, 'link:keyframes').trim()}\n  ${between(code, 'code:context').trim()}\n}\n`,
);
// The steps (specs/steps.spec.json) and the previous and next links (specs/previous-next-links.spec.json) are classes on the product's own
// elements, one stylesheet each. The corners are the shared rule, written for the marker's ring in place of the
// `steps:shape` mark and for an item in place of `previous-next-links:shape`. The steps' rules are also written at the end of
// dist/prose.css: prose reaches into a set of steps (it is not an island) and both stylesheets have no specificity, so
// the one loaded last would decide the list's inset, gaps, measure and the title's text style — with the same rules in
// both, a set of steps is drawn the same whichever comes last (src/styles/steps.test.ts holds the two together).
const shapeFor = (selector) => SHAPE_CSS.replace(/\[data-tanrei-shape\]::before,[\s\S]*$/, '').replaceAll(':where([data-tanrei-shape])', selector).replaceAll('[data-tanrei-shape]', selector).replace(/^/gm, '  ').trim();
const STEPS_SHAPE = '/* steps:shape */';
const stepsSource = sheet('src/styles/steps.css');
if (!stepsSource.includes(STEPS_SHAPE)) throw new Error('steps.css: nowhere to write the corner rule');
const steps = stepsSource.replace(STEPS_SHAPE, shapeFor(':where(.tanrei-steps) > :where(li)::before'));
fs.writeFileSync('dist/steps.css', steps);
fs.appendFileSync('dist/prose.css', `/* The steps' own rules (steps.css), said again after prose's: see scripts/build.js. */\n${between(steps, 'steps:rules').trim()}\n`);
// The timeline (specs/timeline.spec.json) is the steps' form: a class on the product's own ordered list and one
// stylesheet. The corners are the shared rule, written at the `timeline:shape` mark for the two boxes a marker can be —
// the item's generated box, and the product's own glyph. Its rules are said again in dist/prose.css for the steps'
// reason, after the steps' (src/styles/timeline.test.ts holds the two together).
const TIMELINE_SHAPE = '/* timeline:shape */';
const TIMELINE_MARKERS = [':where(.tanrei-timeline) > :where(li)::before', ':where(.tanrei-timeline) > :where(li) > :is(.tanrei-timeline-marker, .tanrei-timeline-marker.tanrei-icon)'];
const timelineSource = writeGlyphAxes(sheet('src/styles/timeline.css'));
if (!timelineSource.includes(TIMELINE_SHAPE)) throw new Error('timeline.css: nowhere to write the corner rule');
const timeline = timelineSource.replace(TIMELINE_SHAPE, TIMELINE_MARKERS.map(shapeFor).join('\n  '));
fs.writeFileSync('dist/timeline.css', timeline);
fs.appendFileSync('dist/prose.css', `/* The timeline's own rules (timeline.css), said again after prose's: see scripts/build.js. */\n${between(timeline, 'timeline:rules').trim()}\n`);
const PREVIOUS_NEXT_SHAPE = '/* previous-next-links:shape */';
const previousNextSource = writeGlyphAxes(sheet('src/styles/previous-next-links.css'));
if (!previousNextSource.includes(PREVIOUS_NEXT_SHAPE)) throw new Error('previous-next-links.css: nowhere to write the corner rule');
fs.writeFileSync('dist/previous-next-links.css', previousNextSource.replace(PREVIOUS_NEXT_SHAPE, shapeFor(':where(.tanrei-previous-next-links-item)')));
// The text of a stylesheet as an element carries it, to add it to the root it is connected to, as a JavaScript string:
// without its comments and its whitespace, by esbuild's CSS printer, which changes nothing else (no rule, selector or
// value is rewritten: `minifyWhitespace` alone). The stylesheet in dist/ is the source as it is. A warning fails the build.
function carried(source) {
  const { code, warnings } = transformSync(source, { loader: 'css', minifyWhitespace: true, logLevel: 'silent' });
  if (warnings.length) throw new Error(`a stylesheet an element carries: ${warnings.map((warning) => warning.text).join('; ')}`);
  return JSON.stringify(code.trim());
}
// The table (specs/table.spec.json) is an element with no shadow root and one stylesheet that draws everything:
// dist/table.css is the source, with the rules by column position written at its `table:positions` mark (the element
// adds none to the page for the positions they cover: src/components/table/table.positions.ts), for a page that draws
// its tables before any script runs; and the same text (without its comments) is written into the element, which
// adds it to the root it is connected to — the compiled module here, the bundle below.
const TABLE_CSS_NAME = 'TANREI_TABLE_CSS';
const TABLE_POSITIONS = '/* table:positions */';
const { shippedPositionRules } = await import('../dist/components/table/table.positions.js');
const tableSheet = sheet('src/styles/table.css');
if (tableSheet.split(TABLE_POSITIONS).length !== 2) throw new Error('table.css: expected one mark to write the rules by column position at');
const tableSource = settled('tanrei-table', tableSheet.replace(TABLE_POSITIONS, () => shippedPositionRules().replace(/\n/g, '\n  ')));
fs.writeFileSync('dist/table.css', tableSource);
const tableText = carried(tableSource);
const tableModule = fs.readFileSync('dist/components/table/table.js', 'utf8');
// Once in the source (a `declare const`, which is not emitted, and one read of it); a module the build already wrote
// into holds the text instead, and is written again from the compiler's output only when that changes.
if (tableModule.split(TABLE_CSS_NAME).length === 2) fs.writeFileSync('dist/components/table/table.js', tableModule.replace(TABLE_CSS_NAME, () => tableText));
else if (!tableModule.includes('tanrei-table) {') && !tableModule.includes(':where(tanrei-table)')) throw new Error(`table.js: expected one ${TABLE_CSS_NAME} to write table.css into`);
// The description list (specs/description-list.spec.json) and the figure (specs/figure.spec.json) are the table's
// form: an element with no shadow root and one stylesheet, written to dist/ for the page and into the element. The
// figure's frame takes the corner-smoothing rule in place of its `figure:shape` mark, as the link and inline code do.
const FIGURE_SHAPE = '/* figure:shape */';
const figureSource = sheet('src/styles/figure.css');
if (!figureSource.includes(FIGURE_SHAPE)) throw new Error('figure.css: nowhere to write the corner rule');
// The app shell (specs/app-shell.spec.json) and the page header (specs/page-header.spec.json) are the same form around
// the product's own regions and the page's own heading. Each decides a layout by a width that is a token — the window's
// two classes, the width from which a head's actions stand beside its title — and a custom property cannot stand in a
// `@media` or a `@container` condition: the source names the token (`token(comp.app-shell.breakpoint.medium)`) and the
// resolved value is written in its place here, in rem, from the generated tokens (scripts/conditions.js). The skip
// link's box takes the corner-smoothing rule in place of the `app-shell:shape` mark.
const APP_SHELL_SHAPE = '/* app-shell:shape */';
const appShellSource = sheet('src/styles/app-shell.css');
if (!appShellSource.includes(APP_SHELL_SHAPE)) throw new Error('app-shell.css: nowhere to write the corner rule');
// The tree view (specs/tree-view.spec.json) is the same form around the product's own nested lists. A row's container
// is the row's `::after` and the ripple's layer a box of its own in the row: each takes the corner-smoothing rule, in
// place of the `tree-view:shape` mark.
const TREE_VIEW_SHAPE = '/* tree-view:shape */';
const treeViewSource = writeGlyphAxes(sheet('src/styles/tree-view.css'));
if (!treeViewSource.includes(TREE_VIEW_SHAPE)) throw new Error('tree-view.css: nowhere to write the corner rule');
const TREE_VIEW_ROW = ':where(tanrei-tree-view) :where(li) > :where(:first-child:not(ul, ol))';
// The link card (specs/link-card.spec.json) is the same form around the product's own anchor. It stands its picture
// beside its text from a width that is a token (comp.link-card.layout.beside-min-width), written into its `@container`
// condition as the page header's is; and the anchor — the card's container — takes the corner-smoothing rule in place
// of the `link-card:shape` mark.
const LINK_CARD_SHAPE = '/* link-card:shape */';
const linkCardSource = writeGlyphAxes(sheet('src/styles/link-card.css'));
if (!linkCardSource.includes(LINK_CARD_SHAPE)) throw new Error('link-card.css: nowhere to write the corner rule');
const SKELETON_SHAPE = '/* skeleton:shape */';
const skeletonSource = sheet('src/styles/skeleton.css');
if (!skeletonSource.includes(SKELETON_SHAPE)) throw new Error('skeleton.css: nowhere to write the corner rule');
const CONDITIONED = [
  { file: 'app-shell', source: appShellSource.replace(APP_SHELL_SHAPE, shapeFor(":where(tanrei-app-shell) > [slot='skip-link']:focus-visible::after")) },
  { file: 'page-header', source: sheet('src/styles/page-header.css') },
  { file: 'link-card', source: linkCardSource.replace(LINK_CARD_SHAPE, shapeFor(':where(tanrei-link-card) > :where(a)')) },
].map((conditioned) => ({ ...conditioned, source: settled(`tanrei-${conditioned.file}`, conditioned.source) }));
const BREADCRUMBS_SHAPE = '/* breadcrumbs:shape */';
const breadcrumbsSource = writeGlyphAxes(sheet('src/styles/breadcrumbs.css'));
if (!breadcrumbsSource.includes(BREADCRUMBS_SHAPE)) throw new Error('breadcrumbs.css: nowhere to write the corner rule');
const defaultTokens = declarations(fs.readFileSync('src/generated/tokens.css', 'utf8'));
const LIGHT_SHEETS = [
  { name: 'TANREI_APP_SHELL_CSS', file: 'app-shell', module: 'dist/components/app-shell/app-shell.js', source: writeConditions(CONDITIONED[0].source, defaultTokens) },
  { name: 'TANREI_PAGE_HEADER_CSS', file: 'page-header', module: 'dist/components/page-header/page-header.js', source: writeConditions(CONDITIONED[1].source, defaultTokens) },
  { name: 'TANREI_LINK_CARD_CSS', file: 'link-card', module: 'dist/components/link-card/link-card.js', source: writeConditions(CONDITIONED[2].source, defaultTokens) },
  // The breadcrumbs (specs/breadcrumbs.spec.json) keep a shadow root for what the product did not write and let one
  // stylesheet draw the product's own anchors in the document, as the table of contents does. A level's
  // corners are the shared rule, written in place of the `breadcrumbs:shape` mark.
  { name: 'TANREI_BREADCRUMBS_CSS', file: 'breadcrumbs', module: 'dist/components/breadcrumbs/breadcrumbs.js', source: settled('tanrei-breadcrumbs', breadcrumbsSource.replace(BREADCRUMBS_SHAPE, shapeFor(':where(tanrei-breadcrumbs) > :where(a)'))) },
  { name: 'TANREI_DESCRIPTION_LIST_CSS', file: 'description-list', module: 'dist/components/description-list/description-list.js', source: settled('tanrei-description-list', sheet('src/styles/description-list.css')) },
  {
    name: 'TANREI_FIGURE_CSS',
    file: 'figure',
    module: 'dist/components/figure/figure.js',
    source: settled('tanrei-figure', figureSource.replace(FIGURE_SHAPE, SHAPE_CSS.replaceAll(':where([data-tanrei-shape])', '&').replaceAll('[data-tanrei-shape]', '&').replace(/^/gm, '    ').trimStart())),
  },
  // The skeleton (specs/skeleton.spec.json) is the same form around the product's own layout and its placeholders: the
  // stylesheet is the whole component before any script runs. A placeholder's box and the two bars a text placeholder
  // generates take the corner-smoothing rule in place of the `skeleton:shape` mark.
  {
    name: 'TANREI_SKELETON_CSS',
    file: 'skeleton',
    module: 'dist/components/skeleton/skeleton.js',
    source: settled('tanrei-skeleton', skeletonSource.replace(SKELETON_SHAPE, [':where(.tanrei-skeleton-placeholder)', ':where(.tanrei-skeleton-placeholder)::before', ':where(.tanrei-skeleton-placeholder)::after'].map((selector) => shapeFor(selector)).join('\n  '))),
  },
  {
    name: 'TANREI_TREE_VIEW_CSS',
    file: 'tree-view',
    module: 'dist/components/tree-view/tree-view.js',
    source: settled('tanrei-tree-view', treeViewSource.replace(TREE_VIEW_SHAPE, [`${TREE_VIEW_ROW}::after`, `${TREE_VIEW_ROW} > :where(.ripple)`].map((selector) => shapeFor(selector)).join('\n  '))),
  },
].map((light) => {
  fs.writeFileSync(`dist/${light.file}.css`, light.source);
  const text = carried(light.source);
  const compiled = fs.readFileSync(light.module, 'utf8');
  // Once in the source; a module the build already wrote into holds the text instead (see the table's, above).
  if (compiled.split(light.name).length === 2) fs.writeFileSync(light.module, compiled.replace(light.name, () => text));
  else if (!compiled.includes(`:where(tanrei-${light.file})`)) throw new Error(`${light.file}.js: expected one ${light.name} to write ${light.file}.css into`);
  return [light.name, text];
});
// The accordion (specs/accordion.spec.json) is the same form around the product's own `details` elements:
// dist/accordion.css draws the whole look and every state before any script runs, and the same text is written into
// the element. Its corners are the shared rule, written in place of the `accordion:shape` mark.
const ACCORDION_CSS_NAME = 'TANREI_ACCORDION_CSS';
const ACCORDION_SHAPE = '/* accordion:shape */';
const accordionSource = writeGlyphAxes(sheet('src/styles/accordion.css'));
if (!accordionSource.includes(ACCORDION_SHAPE)) throw new Error('accordion.css: nowhere to write the corner rule');
const accordionCss = settled('tanrei-accordion', accordionSource.replace(ACCORDION_SHAPE, SHAPE_CSS.replaceAll(':where([data-tanrei-shape])', '&').replaceAll('[data-tanrei-shape]', '&').replace(/^/gm, '    ').trimStart()));
fs.writeFileSync('dist/accordion.css', accordionCss);
const accordionText = carried(accordionCss);
const accordionModule = fs.readFileSync('dist/components/accordion/accordion.js', 'utf8');
if (accordionModule.split(ACCORDION_CSS_NAME).length === 2) fs.writeFileSync('dist/components/accordion/accordion.js', accordionModule.replace(ACCORDION_CSS_NAME, () => accordionText));
else if (!accordionModule.includes(':where(tanrei-accordion)')) throw new Error(`accordion.js: expected one ${ACCORDION_CSS_NAME} to write accordion.css into`);
// The table of contents (specs/table-of-contents.spec.json) keeps a shadow root for what the product did not write and
// lets one stylesheet draw the product's own list of anchors in the document: dist/table-of-contents.css
// draws the list before any script runs, and the same text is written into the element, which adds it to the root it
// is connected to. A row's corners are the shared rule, written in place of the `table-of-contents:shape` mark.
const TABLE_OF_CONTENTS_CSS_NAME = 'TANREI_TABLE_OF_CONTENTS_CSS';
const TABLE_OF_CONTENTS_SHAPE = '/* table-of-contents:shape */';
const tableOfContentsSource = sheet('src/styles/table-of-contents.css');
if (!tableOfContentsSource.includes(TABLE_OF_CONTENTS_SHAPE)) throw new Error('table-of-contents.css: nowhere to write the corner rule');
const tableOfContentsCss = settled('tanrei-table-of-contents', tableOfContentsSource.replace(TABLE_OF_CONTENTS_SHAPE, SHAPE_CSS.replaceAll(':where([data-tanrei-shape])', '&').replaceAll('[data-tanrei-shape]', '&').replace(/^/gm, '    ').trimStart()));
fs.writeFileSync('dist/table-of-contents.css', tableOfContentsCss);
const tableOfContentsText = carried(tableOfContentsCss);
const tableOfContentsFile = 'dist/components/table-of-contents/table-of-contents.js';
const tableOfContentsModule = fs.readFileSync(tableOfContentsFile, 'utf8');
if (tableOfContentsModule.split(TABLE_OF_CONTENTS_CSS_NAME).length === 2) fs.writeFileSync(tableOfContentsFile, tableOfContentsModule.replace(TABLE_OF_CONTENTS_CSS_NAME, () => tableOfContentsText));
else if (!tableOfContentsModule.includes(':where(tanrei-table-of-contents)')) throw new Error(`table-of-contents.js: expected one ${TABLE_OF_CONTENTS_CSS_NAME} to write table-of-contents.css into`);
// The icon style is one source too (src/styles/icons.ts): the components draw their own icons with the same declarations.
const { iconsCss } = await import('../dist/styles/icons.js');
fs.writeFileSync('dist/icons.css', iconsCss());
fs.writeFileSync('dist/shape.css', `/* Corner smoothing for a light-DOM box: put data-tanrei-shape on it and name its radius token in --tanrei-corner-radius (and set --tanrei-corner-pill: 1 on a pill). */\n@layer tanrei.components {\n${SHAPE_CSS.replace(/^/gm, '  ')}\n}\n`);
// The page's base (`@tanrei/web/base.css`), and `@tanrei/web/tanrei.css`: the base, the tokens and every other
// stylesheet the package exports, in one file, in the order of the exports (prose before the link, the steps and the
// timeline, whose rules prose says again after its own). The list is the exports' own (scripts/stylesheets.js), so a
// stylesheet added to them is in the file.
fs.copyFileSync('src/styles/base.css', 'dist/base.css');
fs.writeFileSync('dist/tanrei.css', allStylesheets(JSON.parse(fs.readFileSync('package.json', 'utf8')), (file) => fs.readFileSync(file, 'utf8')));
fs.cpSync('src/generated/systems', 'dist/systems', { recursive: true });
// Each shipped system's components manifest, the default's among them (`@tanrei/web/systems/<id>.components.json`):
// what the system ships, with the module that registers each component, generated beside the system's tokens.
const manifests = fs.readdirSync('../../tokens/generated', { withFileTypes: true }).filter((entry) => entry.isDirectory() && fs.existsSync(`../../tokens/generated/${entry.name}/components.json`));
for (const { name } of manifests) fs.copyFileSync(`../../tokens/generated/${name}/components.json`, `dist/systems/${name}.components.json`);
// Each shipped system's theme colors, the surface of each scheme (`@tanrei/web/systems/<id>.theme-color.json`, for
// `themeColorMeta()`): read from the resolved DTCG `pnpm generate` writes for design tools, design/tokens/[<id>/]. The
// resolved values themselves are not shipped here — about 0.5 MB a scheme, which every web install would carry: a
// program that reads values gets them from design/tokens or from `tanrei build`'s tokens output.
for (const { name } of manifests) {
  const dir = name === DEFAULT_SYSTEM ? '../../design/tokens' : `../../design/tokens/${name}`;
  const prefix = `${CONFIG.namespace}.`;
  const documents = Object.fromEntries(fs.readdirSync(dir).filter((file) => file.startsWith(prefix) && file.endsWith('.tokens.json')).sort()
    .map((file) => [file.slice(prefix.length, -'.tokens.json'.length), JSON.parse(fs.readFileSync(`${dir}/${file}`, 'utf8'))]));
  if (!Object.keys(documents).length) throw new Error(`${dir}: no resolved ${prefix}<scheme>.tokens.json for system "${name}" — run pnpm generate`);
  fs.writeFileSync(`dist/systems/${name}.theme-color.json`, `${JSON.stringify(themeColors(documents), null, 2)}\n`);
}
// The entries written from those manifests (scripts/entries.js): `@tanrei/web/<id>` registers what system
// <id> ships, `@tanrei/web/all` every component, and `@tanrei/web/custom-elements/<id>.json` is the elements' manifest
// of the components system <id> ships.
const shipped = readManifests();
for (const [file, text] of Object.entries(entryFiles(shipped))) fs.writeFileSync(`dist/${file}`, text);
fs.mkdirSync('dist/custom-elements', { recursive: true });
const elements = JSON.parse(fs.readFileSync('custom-elements.json', 'utf8'));
for (const [id, manifest] of shipped.manifests) fs.writeFileSync(`dist/custom-elements/${id}.json`, JSON.stringify(systemElements(elements, manifest, shipped.catalog)));
// A shipped system that moves a width a condition is written from gets that stylesheet written for it, beside its
// tokens: `dist/systems/<id>.app-shell.css`, `dist/systems/<id>.page-header.css` (`@tanrei/web/systems/<id>.app-shell.css`).
// A system that only restyles needs none — the default's conditions are its own — and none is written.
const conditionedForSystems = [];
for (const system of fs.readdirSync('src/generated/systems').filter((file) => file.endsWith('.css'))) {
  const values = declarations(fs.readFileSync(`src/generated/systems/${system}`, 'utf8'), defaultTokens);
  for (const { file, source } of CONDITIONED) {
    if (tokensIn(source).every((id) => resolved(id, values) === resolved(id, defaultTokens))) continue;
    const name = `${system.replace(/\.css$/, '')}.${file}.css`;
    fs.writeFileSync(`dist/systems/${name}`, writeConditions(source, values));
    conditionedForSystems.push(`dist/systems/${name}`);
  }
}
// The bundle defines every component this package has, as `@tanrei/web/all` does, for demos and the test harness,
// which draw each component under a system that ships it.
const bundle = await build({
  stdin: { contents: bundleSource(shipped), resolveDir: '.', loader: 'ts', sourcefile: 'tanrei.bundle.ts' },
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  sourcemap: true,
  metafile: true,
  outfile: 'dist/tanrei.bundle.js',
  // The minifier leaves template literals as they are: the components' `css` templates lose their comments and
  // indentation on the way in (scripts/css-literals.js). The bundle is made from the sources, which `sideEffects` does
  // not name: a source is a side effect where its built module is (scripts/source-side-effects.js). A module that
  // plugin resolves is not given the tsconfig esbuild finds by itself, so it is named here for every module
  // (`useDefineForClassFields: false`, which Lit's reactive properties need).
  plugins: [sourceSideEffectsPlugin(path.resolve('.')), cssLiteralsPlugin()],
  tsconfig: 'tsconfig.json',
  // A development bundle: debug reports (src/primitives/report.ts) stay on. esbuild would otherwise define
  // process.env.NODE_ENV as "production" for a minified browser bundle.
  define: { 'process.env.NODE_ENV': '"development"', [TABLE_CSS_NAME]: tableText, [ACCORDION_CSS_NAME]: accordionText, [TABLE_OF_CONTENTS_CSS_NAME]: tableOfContentsText, ...Object.fromEntries(LIGHT_SHEETS) },
});
// The bundle inlines Lit, whose licence asks for its copyright notice and licence text in every copy: they are
// written beside it, from the packages the bundle was made from.
writeThirdPartyLicenses('dist', Object.keys(bundle.metafile.inputs).map((input) => path.resolve(input)), { what: 'dist/tanrei.bundle.js (and its source map)' });
// The compiler's modules too (dist/components/, dist/primitives/, dist/styles/ and the rest), which a bundler of the
// package's users reads: their `css` templates lose comments and indentation the same way. This runs last, after
// everything above that imports a module from dist/ to write a sheet. The compiler writes them without source maps
// (tsconfig.json): a map of a module names its source under src/, which the package does not ship, so it would lead a
// debugger or a product's bundler to files only this repository has. The bundle's map carries its sources in itself.
for (const file of fs.readdirSync('dist', { recursive: true })) {
  if (!file.endsWith('.js') || file === 'tanrei.bundle.js' || file.startsWith(`links${path.sep}`)) continue;
  const source = fs.readFileSync(`dist/${file}`, 'utf8');
  const { code, edits } = minifyCssLiterals(source);
  if (edits.length) fs.writeFileSync(`dist/${file}`, code);
}
// Each module's bundled form, from the module as it is now complete (scripts/bundled-forms.js): what a browser bundler
// takes, with the `DEBUG` constant written in place as the bare `process.env.NODE_ENV` test it replaces.
const bundledForms = writeBundledForms('dist');
// `@tanrei/web/links/node`, the build-time helper (src/links/node/REQUIREMENTS.md). It runs under Node only
// and is JavaScript with types written beside it, so the compiler above does not emit it: its files are copied as
// they are. Nothing the bundle above is made from imports it (LKD-1; src/links/node/test/surface.test.mjs).
fs.mkdirSync('dist/links/node', { recursive: true });
for (const file of fs.readdirSync('src/links/node')) if (/\.(?:js|d\.ts)$/.test(file)) fs.copyFileSync(`src/links/node/${file}`, `dist/links/node/${file}`);
fs.chmodSync('dist/links/node/cli.js', 0o755);
console.log(`✔ web: dist/tokens.css, dist/icons.css, dist/text.css, dist/prose.css, dist/link.css, dist/steps.css, dist/timeline.css, dist/previous-next-links.css, dist/code.css, dist/table.css, dist/accordion.css, dist/table-of-contents.css, dist/description-list.css, dist/figure.css, dist/app-shell.css, dist/page-header.css, dist/link-card.css, dist/tree-view.css, dist/breadcrumbs.css, dist/skeleton.css, dist/shape.css, dist/callout.css, dist/empty-state.css, dist/avatar.css, dist/keyboard-shortcut.css, dist/menubar.css, dist/app-bar.css, dist/cloak.css, dist/systems/*.css, dist/systems/*.components.json, dist/systems/<id>.theme-color.json, dist/<id>.js, dist/all.js, dist/custom-elements/*.json, dist/tanrei.bundle.js, ${bundledForms.length} bundled forms (dist/**/*.bundled.js)` + conditionedForSystems.map((file) => `, ${file}`).join(''));
