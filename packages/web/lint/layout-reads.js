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
// The primitives (src/primitives/) are not linted: reading the layout is what they are for.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint`
// (lint/oxlintrc.json), held by test/layout-reads.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** The reads refused: each a size or a position an element not laid out reads as 0, or as a box of nothing. */
export const LAYOUT_READS = new Set(['offsetHeight', 'offsetWidth', 'clientHeight', 'clientWidth', 'scrollHeight', 'scrollWidth', 'getBoundingClientRect', 'getClientRects']);

const MESSAGE =
  'A component reads `{{read}}` itself. An element not laid out yet — in a dialog or a sheet not shown yet, under display: none — reads 0 and a box at the window\'s corner, and what is placed by it stays wrong once it is shown. ' +
  'Read it through src/primitives/laid-out.ts: `new LaidOut(() => this.place())` and `.read(element)` give its layout only once it is laid out, and call `place` back when it is (`readLayout(element)` where nothing is placed again). ' +
  'Reads made before this rule are listed in lint/layout-reads.allowlist, which only shrinks: do not add a line.';

const STALE =
  'lint/layout-reads.allowlist lists {{count}} more `{{read}}` in `{{where}}` than this file makes: take the line off (the list only shrinks).';

/** The allowlist's lines, as counts by `file where read`. */
function readAllowlist(file) {
  const counts = new Map();
  if (!file) return counts;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length !== 3) throw new Error(`${file}: a line is "<file> <where> <read>": ${JSON.stringify(raw)}`);
    const key = parts.join(' ');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

const allowlists = new Map();
function allowlistAt(file) {
  if (!allowlists.has(file)) allowlists.set(file, readAllowlist(file));
  return allowlists.get(file);
}

/** A property name as written (`a.b`, `a['b']`, `{ b } = a`), or null where it is computed. */
function nameOf(key, computed) {
  if (!key) return null;
  if (!computed && key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  if (key.type === 'TemplateLiteral' && key.expressions.length === 0) return key.quasis[0].value.cooked;
  return null;
}

/** A class member's or a declaration's name, for the allowlist. */
function memberName(node) {
  const key = node.key;
  if (!key) return '(anonymous)';
  if (key.type === 'PrivateIdentifier') return `#${key.name}`;
  return nameOf(key, node.computed) ?? '[computed]';
}

function topLevelName(statement) {
  const declaration = statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration' ? statement.declaration : statement;
  if (!declaration) return '(module)';
  if ((declaration.type === 'ClassDeclaration' || declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassExpression') && declaration.id) return declaration.id.name;
  if (declaration.type === 'VariableDeclaration') {
    const id = declaration.declarations[0]?.id;
    if (id?.type === 'Identifier') return id.name;
  }
  return statement.type === 'ExportDefaultDeclaration' ? 'default' : '(module)';
}

/** Where a read is: `Class.member` within a class, the top-level declaration's name outside one, else `(module)`. */
function whereOf(node) {
  let member = null;
  let top = null;
  for (let at = node; at; at = at.parent) {
    if (!member && (at.type === 'MethodDefinition' || at.type === 'PropertyDefinition' || at.type === 'AccessorProperty') && at.parent?.type === 'ClassBody') member = at;
    if (at.parent?.type === 'Program') top = at;
  }
  const name = top ? topLevelName(top) : '(module)';
  return member ? `${name}.${memberName(member)}` : name;
}

/** The rule, in ESLint's shape (`meta`, `create(context)`), which oxlint's JS plugins take. */
const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A component reads sizes and positions only through the "place once laid out" primitive (src/primitives/laid-out.ts).' },
    messages: { read: MESSAGE, stale: STALE },
    schema: [
      {
        type: 'object',
        properties: {
          root: { type: 'string', description: 'The directory the allowlist names files under (default: src/components/).' },
          allowlist: { type: 'string', description: 'The allowlist (default: lint/layout-reads.allowlist); an empty string for none.' },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const options = context.options[0] ?? {};
    const root = options.root ? path.resolve(options.root) : path.join(here, '../src/components');
    const listFile = options.allowlist === undefined ? path.join(here, 'layout-reads.allowlist') : options.allowlist && path.resolve(options.allowlist);
    const allowed = allowlistAt(listFile);
    const relative = path.relative(root, context.filename).split(path.sep).join('/');
    const file = relative.startsWith('..') || path.isAbsolute(relative) ? null : relative;
    /** The reads of this file, in the order written, by `file where read`. */
    const found = new Map();

    function saw(node, read) {
      const where = whereOf(node);
      const key = `${file} ${where} ${read}`;
      const sites = found.get(key) ?? [];
      sites.push(node);
      found.set(key, sites);
      // Outside the root no line holds a read; inside it, the reads beyond its lines' count are refused.
      if (!file || sites.length > (allowed.get(key) ?? 0)) context.report({ node, messageId: 'read', data: { read } });
    }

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
        if (!file) return;
        const prefix = `${file} `;
        for (const [key, count] of allowed) {
          if (!key.startsWith(prefix)) continue;
          const more = count - (found.get(key)?.length ?? 0);
          if (more <= 0) continue;
          const [, where, read] = key.split(' ');
          context.report({ node: program, messageId: 'stale', data: { count: String(more), where, read } });
        }
      },
    };
  },
};

export default {
  meta: { name: 'tanrei' },
  rules: { 'layout-reads': rule },
};
