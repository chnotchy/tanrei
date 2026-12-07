// What the package's lint rules share: where in a file a node is (`Class.member`, or the top-level name), a property's
// name as written, the files a rule speaks for, and a shrinking allowlist of the sites written before a rule (one line
// per site: the file under src/components/, where in it, and what it is), held both ways — a site beyond the lines for
// its place is refused, and a line no site matches any more is refused too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** The package's sources and its components, as the rules name them by default. */
export const SRC = path.join(here, '../src');
export const COMPONENTS = path.join(SRC, 'components');

/** `file` relative to `root`, `/`-separated, or null where it is not under it. */
export function under(root, file) {
  const relative = path.relative(root, file).split(path.sep).join('/');
  return relative.startsWith('..') || path.isAbsolute(relative) ? null : relative;
}

/** A property name as written (`a.b`, `a['b']`, `{ b } = a`), or null where it is computed. */
export function nameOf(key, computed) {
  if (!key) return null;
  if (!computed && key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
  if (key.type === 'TemplateLiteral' && key.expressions.length === 0) return key.quasis[0].value.cooked;
  return null;
}

/** A class member's or a declaration's name, for an allowlist. */
export function memberName(node) {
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

/** Where a node is: `Class.member` within a class, the top-level declaration's name outside one, else `(module)`. */
export function whereOf(node) {
  let member = null;
  let top = null;
  for (let at = node; at; at = at.parent) {
    if (!member && (at.type === 'MethodDefinition' || at.type === 'PropertyDefinition' || at.type === 'AccessorProperty') && at.parent?.type === 'ClassBody') member = at;
    if (at.parent?.type === 'Program') top = at;
  }
  const name = top ? topLevelName(top) : '(module)';
  return member ? `${name}.${memberName(member)}` : name;
}

/** An allowlist's lines, as counts by `file where what`. */
function readAllowlist(file) {
  const counts = new Map();
  if (!file) return counts;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length !== 3) throw new Error(`${file}: a line is "<file> <where> <what>": ${JSON.stringify(raw)}`);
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

/** The options a rule with an allowlist takes: where its files are named from, and its list. */
export const allowlistSchema = (list, root = 'src/components/') => [
  {
    type: 'object',
    properties: {
      root: { type: 'string', description: `The directory the allowlist names files under (default: ${root}).` },
      allowlist: { type: 'string', description: `The allowlist (default: lint/${list}); an empty string for none.` },
    },
    additionalProperties: false,
  },
];

/**
 * The sites of one file against a rule's allowlist. The rule's files are those under `root` (by default `byDefault`:
 * src/components/), each held to its lines; the rest of the package's sources (src/primitives/ and the other modules
 * outside the components) are where what the rule refuses is written once, and are not held. A rule that holds every
 * module of src/, the primitives too, passes `SRC` as `byDefault`. A file outside the package's sources (a fixture of
 * the rule's test) has no line, and every site in it is refused.
 *
 * `saw(node, what, messageId, data)` counts a site and reports it when it is beyond its lines; `stale(messageId)`
 * reports, at the end of the file, each line no site matches.
 */
export function allowlisted(context, list, byDefault = COMPONENTS) {
  const options = context.options[0] ?? {};
  const root = options.root ? path.resolve(options.root) : byDefault;
  const listFile = options.allowlist === undefined ? path.join(here, list) : options.allowlist && path.resolve(options.allowlist);
  const allowed = allowlistAt(listFile);
  const file = under(root, context.filename);
  const exempt = !file && under(SRC, context.filename) !== null;
  /** The sites of this file, in the order written, by `file where what`. */
  const found = new Map();
  return {
    exempt,
    saw(node, what, messageId, data) {
      if (exempt) return;
      const key = `${file} ${whereOf(node)} ${what}`;
      const sites = found.get(key) ?? [];
      sites.push(node);
      found.set(key, sites);
      // Outside the root no line holds a site; inside it, the sites beyond its lines' count are refused.
      if (!file || sites.length > (allowed.get(key) ?? 0)) context.report({ node, messageId, data });
    },
    stale(program, messageId) {
      if (!file) return;
      const prefix = `${file} `;
      for (const [key, count] of allowed) {
        if (!key.startsWith(prefix)) continue;
        const more = count - (found.get(key)?.length ?? 0);
        if (more <= 0) continue;
        const [, where, what] = key.split(' ');
        context.report({ node: program, messageId, data: { count: String(more), where, what } });
      }
    },
  };
}
