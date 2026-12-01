// The lint rule `tanrei/layout-reads`: a component reads no size and no position of its own (`offsetHeight`,
// `offsetWidth`, `clientHeight`, `clientWidth`, `scrollHeight`, `scrollWidth`, `getBoundingClientRect()`,
// `getClientRects()`), on whatever it reads them from. It reads them through src/primitives/laid-out.ts, which reads
// only an element that is laid out and waits for one that is not.
//
// Why: an element in a dialog or a sheet not shown yet (under `display: none`) reads 0 for every size and a box of
// nothing at the window's corner, and what is placed by that read stays wrong once it is shown. The same defect was
// fixed one component at a time — a calendar's year list, a navigation drawer's items and its column, a menu's and a
// docked picker's anchor — each by waiting with the shared resize observer until the part had a size. The primitive
// is that wait, written once; this rule keeps a new read from being written without it.
//
// The reads made before the rule are listed in lint/layout-reads.allowlist, one line per read, by the file (under
// src/components/), where in it (`Class.member`, or the top-level name), and what is read. The list only shrinks: a
// read beyond the lines for its place is refused, and a line no read matches any more is refused too (take it off).
// The rest of src/ (the primitives, src/primitives/, and the modules outside the components) is not held by this rule:
// reading the layout is what the primitives are for.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/layout-reads.test.mjs.
import { allowlistSchema, allowlisted, nameOf } from './sites.js';

/** The reads refused: each a size or a position an element not laid out reads as 0, or as a box of nothing. */
export const LAYOUT_READS = new Set(['offsetHeight', 'offsetWidth', 'clientHeight', 'clientWidth', 'scrollHeight', 'scrollWidth', 'getBoundingClientRect', 'getClientRects']);

const MESSAGE =
  'A component reads `{{read}}` itself. An element not laid out yet — in a dialog or a sheet not shown yet, under display: none — reads 0 and a box at the window\'s corner, and what is placed by it stays wrong once it is shown. ' +
  'Read it through src/primitives/laid-out.ts: `new LaidOut(() => this.place())` and `.read(element)` give its layout only once it is laid out, and call `place` back when it is (`readLayout(element)` where nothing is placed again). ' +
  'Reads made before this rule are listed in lint/layout-reads.allowlist, which only shrinks: do not add a line.';

const STALE =
  'lint/layout-reads.allowlist lists {{count}} more `{{what}}` in `{{where}}` than this file makes: take the line off (the list only shrinks).';

/** The rule, in ESLint's shape (`meta`, `create(context)`), which oxlint's JS plugins take. */
const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A component reads sizes and positions only through the "place once laid out" primitive (src/primitives/laid-out.ts).' },
    messages: { read: MESSAGE, stale: STALE },
    schema: allowlistSchema('layout-reads.allowlist'),
  },
  create(context) {
    const sites = allowlisted(context, 'layout-reads.allowlist');
    if (sites.exempt) return {};
    const saw = (node, read) => sites.saw(node, read, 'read', { read });
    return {
      MemberExpression(node) {
        const read = nameOf(node.property, node.computed);
        if (read && LAYOUT_READS.has(read)) saw(node.property, read);
      },
      // `const { offsetHeight } = element` reads it as surely as `element.offsetHeight` does.
      ObjectPattern(node) {
        for (const property of node.properties) {
          if (property.type !== 'Property') continue;
          const read = nameOf(property.key, property.computed);
          if (read && LAYOUT_READS.has(read)) saw(property.key, read);
        }
      },
      'Program:exit'(program) {
        sites.stale(program, 'stale');
      },
    };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { 'layout-reads': rule },
};
