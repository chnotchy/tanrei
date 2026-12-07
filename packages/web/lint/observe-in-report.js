// The lint rule `tanrei/observe-in-report`: what runs in a resize observer's report gives no element to a resize
// observer there that the frame cannot deliver.
//
// Why: a frame tells its resize observers of sizes in rounds, after its layout. Each round delivers only the boxes
// deeper in the flat tree than the shallowest box delivered in the round before, and an element given to an observer
// in the middle of the rounds is new, so it is due: no deeper than that box, it is left for the next frame, and the
// browser raises "ResizeObserver loop completed with undelivered notifications" (src/primitives/first-observer.ts).
// `FollowController` let go of all it observed and observed the root element again inside the read phase's report,
// whose round has just delivered the root element, and a menu that opened its submenu raised the error.
//
// Two kinds of report, read apart:
//   - an observer's own report: the callback handed to `new ResizeObserver(…)` or to `new ResizeWatch(…)`
//     (src/primitives/resize-watch.ts), and a report handler set on the first observer, `reports.set(element, handler)`
//     (src/primitives/first-observer.ts). It may come in any round, after boxes of any depth, so it gives no element to
//     a resize observer at all. What it would observe is observed in the next frame's read phase (`readInPhase()`, as
//     `holdInput()` in src/components/chat-composer/chat-composer.ts does), or in a frame callback of a primitive
//     (`observeLater()` in src/primitives/follow.ts).
//   - the frame's read phase: a read handed to `readInPhase(owner, read)` (src/primitives/read-phase.ts), and the write
//     it returns. The phase is the first observer's report of the root element, given to it in a frame callback, so it
//     comes in the frame's first round, which delivered the root element: every other element is deeper, and is
//     delivered in the next round. The root element itself is not, so the phase never gives the root element to an
//     observer (`.observe(<…>.documentElement)`).
//
// What is reached from a report, read from the syntax of the one module: the functions it calls by name — a member
// of the enclosing class (`this.run()`), a static member (`Thing.measure()`), a function or a `const` of the module,
// a method handed on bound (`this.measure.bind(this)`) — and, within them, a function written in place that is
// returned (a phase read's write) or handed to a call that may run it now (`holdSized(() => this.now())`,
// `entries.forEach(…)`). A function handed to a call that runs it later (`LATER`: a frame callback, a timer, a
// microtask, a promise, a listener, the phase) or to a constructor (an observer's) is not reached. A call that passes
// `true` or `false` (or leaves a parameter at such a default) has the callee's `if (<parameter>)`,
// `<parameter> ? … : …`, `<parameter> && …` and a guard that returns (`if (!<parameter>) return;`) read with that
// value, so `watch(followed, sized, false)` does not reach the `observe()` under `if (observe)`.
//
// An observe is `.observe()` on a resize observer — a name given `new ResizeObserver(…)` or typed `ResizeObserver`
// anywhere in the module, a method or function that returns one it makes, the expression that makes one, and
// `firstObserver` — or `.resume()` on a resize watch (a name given `new ResizeWatch(…)` or typed `ResizeWatch`),
// which observes again what it holds. A resize watch's `watch()` is not read: `watch()` of an element the watch holds
// already does nothing (a column watched again as it is reported), which the syntax cannot tell.
//
// What it cannot see, and the browser tests (src/resize-loop.test.ts, the components' own) are for:
//   - another module: a report that calls a controller or a primitive which observes (a report that starts a
//     `FollowController`), or a callback another module runs in a report;
//   - a microtask the report starts, which runs before the frame's next round: a Lit update the report asks for
//     (`requestUpdate()`, a property set) and its `updated()`, a `readTogether()` read, a mutation observer told of a
//     write the report made;
//   - a call through a value: a function kept in a field or a map and called from there, `super`, a getter;
//   - a resize watch's first `watch()` of an element in a report, an argument that holds the root element under
//     another name in the read phase, and two classes or scopes of the module that use one name for different things.
//
// Sites written before the rule are listed in lint/observe-in-report.allowlist, one line per site, by the file (under
// src/), where in it (`Class.member`, or the top-level name), and what it calls. The list only shrinks: a site beyond
// the lines for its place is refused, and a line no site matches any more is refused too (take it off).
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/observe-in-report.test.mjs.
import { SRC, allowlistSchema, allowlisted, memberName, nameOf } from './sites.js';

/** The calls that run a function handed to them later, never in the call: what they are given is not reached. */
export const LATER = new Set([
  'requestAnimationFrame',
  'setTimeout',
  'setInterval',
  'requestIdleCallback',
  'queueMicrotask',
  'readTogether',
  'readInPhase',
  'afterFirstPaint',
  'afterTwoFrames',
  'then',
  'catch',
  'finally',
  'addEventListener',
]);

const WHY =
  'A frame delivers, in each round of its resize reports, only the boxes deeper in the tree than the shallowest one the round before delivered: an element given to an observer in the middle of the rounds, no deeper than that, is left for the next frame, and the browser raises "ResizeObserver loop completed with undelivered notifications" (src/primitives/first-observer.ts). ';

const OWN =
  '`{{call}}` gives an element to a resize observer in a resize observer\'s report ({{path}}). ' +
  WHY +
  'A report may come in any round, after boxes of any depth. Observe it in the next frame\'s read phase (`readInPhase()`, as `holdInput()` in src/components/chat-composer/chat-composer.ts does), where every element but the root is deeper than what was delivered, or in a frame callback of a primitive (`observeLater()` in src/primitives/follow.ts). ' +
  'Sites written before this rule are listed in lint/observe-in-report.allowlist, which only shrinks: do not add a line.';

const ROOT =
  '`{{call}}` gives the root element to a resize observer in the frame\'s read phase ({{path}}). ' +
  WHY +
  'The phase is the report of the root element, in the frame\'s first round: given again there, the root element is no deeper than itself. Keep it observed, or give it to the observer in a frame callback before the frame\'s layout, as src/primitives/read-phase.ts does. ' +
  'Sites written before this rule are listed in lint/observe-in-report.allowlist, which only shrinks: do not add a line.';

const STALE =
  'lint/observe-in-report.allowlist lists {{count}} more `{{what}}` in `{{where}}` than this file makes: take the line off (the list only shrinks).';

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const WRAPPERS = new Set(['ChainExpression', 'TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'ParenthesizedExpression']);
const NOT_CHILDREN = new Set(['parent', 'range', 'loc', 'start', 'end']);
const KINDS = ['ResizeObserver', 'ResizeWatch'];

/** `node` without the wrappers that do not change its value (`a?.b`, `a!`, `a as T`, parentheses). */
function bare(node) {
  let at = node;
  while (at && WRAPPERS.has(at.type)) at = at.expression;
  return at;
}

/** The child nodes of `node`, in source order. */
function* childrenOf(node) {
  for (const key of Object.keys(node)) {
    if (NOT_CHILDREN.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === 'string') yield item;
    } else if (value && typeof value.type === 'string') yield value;
  }
}

/** Every node under `node` (itself first); not into the functions written in it where `functions` is false. */
function* walk(node, { functions = true } = {}) {
  yield node;
  for (const child of childrenOf(node)) {
    if (!functions && FUNCTIONS.has(child.type)) continue;
    yield* walk(child, { functions });
  }
}

/** The name a callee or a receiver ends in: `x` of `x`, `a.b.x`, `a?.x`, `a['x']`; null where it is computed. */
function lastName(node) {
  const at = bare(node);
  if (at?.type === 'Identifier') return at.name;
  if (at?.type === 'MemberExpression') return nameOf(at.property, at.computed);
  return null;
}

/** Whether `node` is `new <name>(…)` (`new ResizeObserver(…)`, `new globalThis.ResizeObserver(…)`). */
const isNew = (node, name) => node?.type === 'NewExpression' && lastName(node.callee) === name;

/** Whether `expression` makes a `name` itself (`x ??= new ResizeObserver(…)`, `typeof … ? null : new …`). */
function makes(expression, name) {
  if (!expression) return false;
  for (const node of walk(expression, { functions: false })) if (isNew(node, name)) return true;
  return false;
}

/** Whether a type annotation names `name` (`ResizeObserver | null`). */
function typed(annotation, name) {
  if (!annotation) return false;
  for (const node of walk(annotation)) if (node.type === 'TSTypeReference' && lastName(node.typeName) === name) return true;
  return false;
}

/** The class `node` is written in, or null. */
function classOf(node) {
  for (let at = node.parent; at; at = at.parent) if (at.type === 'ClassBody') return at.parent;
  return null;
}

/** A parameter's name, and the boolean it defaults to where it has one. */
function parameterOf(parameter) {
  if (parameter?.type === 'Identifier') return { name: parameter.name };
  if (parameter?.type === 'AssignmentPattern' && parameter.left.type === 'Identifier') {
    const value = parameter.right.type === 'Literal' && typeof parameter.right.value === 'boolean' ? parameter.right.value : undefined;
    return { name: parameter.left.name, value };
  }
  if (parameter?.type === 'TSParameterProperty') return parameterOf(parameter.parameter);
  return null;
}

/** Whether `node` is a document's root element as written: `document.documentElement`, `x.ownerDocument.documentElement`. */
const isRoot = (node) => lastName(node) === 'documentElement' && bare(node).type === 'MemberExpression';

/** What one module says about its functions, its observers and its reports. */
function readModule(program) {
  /** By each class, its members that are functions (methods, and fields given a function), by name. */
  const members = new Map();
  /** Each class by its name, for a static member called through it. */
  const classes = new Map();
  /** The functions of the module (declared, or a `const` given one), by name. */
  const functions = new Map();
  /** The name each function is known by, in a path. */
  const names = new Map();
  /** By each kind (`ResizeObserver`, `ResizeWatch`), the names that hold one, and the methods and functions that return one. */
  const holders = new Map(KINDS.map((kind) => [kind, new Set()]));
  const makers = new Map(KINDS.map((kind) => [kind, new Set()]));
  /** The local names of what src/primitives/first-observer.ts exports, by their exported name. */
  const imported = new Map();

  const hold = (name, value, annotation) => {
    if (name) for (const kind of KINDS) if (makes(value, kind) || typed(annotation, kind)) holders.get(kind).add(name);
  };
  const returns = (name, fn) => {
    for (const kind of KINDS) {
      let made = typed(fn.returnType, kind);
      if (fn.body?.type !== 'BlockStatement') made ||= makes(fn.body, kind);
      else for (const node of walk(fn.body, { functions: false })) if (node.type === 'ReturnStatement' && makes(node.argument, kind)) made = true;
      if (made) makers.get(kind).add(name);
    }
  };
  const named = (name, fn, into) => {
    into.set(name, fn);
    names.set(fn, name);
    returns(name, fn);
  };

  for (const node of walk(program)) {
    switch (node.type) {
      case 'ClassDeclaration':
      case 'ClassExpression': {
        const own = new Map();
        members.set(node, own);
        if (node.id) classes.set(node.id.name, node);
        for (const member of node.body.body) {
          const name = memberName(member);
          if (member.type === 'MethodDefinition' && member.kind === 'method' && member.value) named(name, member.value, own);
          else if (member.type === 'PropertyDefinition' || member.type === 'AccessorProperty') {
            const value = bare(member.value);
            if (value && FUNCTIONS.has(value.type)) named(name, value, own);
            hold(name, member.value, member.typeAnnotation);
          }
        }
        break;
      }
      case 'FunctionDeclaration':
        if (node.id) named(node.id.name, node, functions);
        break;
      case 'VariableDeclarator':
        if (node.id.type === 'Identifier') {
          const value = bare(node.init);
          if (value && FUNCTIONS.has(value.type)) named(node.id.name, value, functions);
          hold(node.id.name, node.init, node.id.typeAnnotation);
        }
        break;
      case 'AssignmentExpression':
        hold(lastName(node.left), node.right);
        break;
      case 'Identifier':
        // A parameter typed as one (`(observer: ResizeObserver) => …`).
        if (node.typeAnnotation && FUNCTIONS.has(node.parent?.type)) hold(node.name, null, node.typeAnnotation);
        break;
      case 'ImportDeclaration':
        if (/(^|\/)first-observer(\.js)?$/.test(node.source.value))
          for (const specifier of node.specifiers) if (specifier.type === 'ImportSpecifier') imported.set(nameOf(specifier.imported, false), specifier.local.name);
        break;
    }
  }
  if (imported.has('firstObserver')) holders.get('ResizeObserver').add(imported.get('firstObserver'));
  const reportsName = imported.get('reports');

  /** The function `node` names where it is called or handed on, or null: `this.x`, `Thing.x`, `x`, `this.x.bind(this)`. */
  const resolve = (node) => {
    let at = bare(node);
    if (at?.type === 'CallExpression' && lastName(at.callee) === 'bind') at = bare(bare(at.callee).object);
    if (!at) return null;
    if (FUNCTIONS.has(at.type)) return at;
    if (at.type === 'Identifier') return functions.get(at.name) ?? null;
    if (at.type !== 'MemberExpression') return null;
    const name = nameOf(at.property, at.computed);
    const object = bare(at.object);
    if (object.type === 'ThisExpression') return members.get(classOf(at))?.get(name) ?? null;
    if (object.type === 'Identifier' && classes.has(object.name)) return members.get(classes.get(object.name))?.get(name) ?? null;
    return null;
  };

  /** Whether `receiver` is a `kind` (`ResizeObserver`, `ResizeWatch`) as far as the module says. */
  const holds = (receiver, kind) => {
    const at = bare(receiver);
    if (!at) return false;
    if (makes(at, kind)) return true;
    if (at.type === 'CallExpression') return makers.get(kind).has(lastName(at.callee));
    return holders.get(kind).has(lastName(at));
  };

  /** The module's reports: the function, its kind (`own`, `phase`), and what hands it over, for a path. */
  const reports = [];
  for (const node of walk(program)) {
    let report = null;
    if (isNew(node, 'ResizeObserver') || isNew(node, 'ResizeWatch')) report = { handed: node.arguments[0], kind: 'own', by: `new ${lastName(node.callee)}` };
    else if (node.type === 'CallExpression' && lastName(node.callee) === 'readInPhase') report = { handed: node.arguments[1], kind: 'phase', by: 'readInPhase' };
    else if (node.type === 'CallExpression' && reportsName && lastName(node.callee) === 'set' && lastName(bare(node.callee).object) === reportsName)
      report = { handed: node.arguments[1], kind: 'own', by: `${reportsName}.set` };
    const fn = report?.handed && resolve(report.handed);
    if (fn) reports.push({ fn, kind: report.kind, by: report.by });
  }

  return { names, resolve, holds, reports };
}

/** The value `node` has where the call fixed `values` (a parameter, `!parameter`), or undefined. */
function fixedValue(node, values) {
  const at = bare(node);
  if (at?.type === 'Identifier' && values.has(at.name)) return values.get(at.name);
  if (at?.type === 'UnaryExpression' && at.operator === '!') {
    const value = fixedValue(at.argument, values);
    return value === undefined ? undefined : !value;
  }
  return undefined;
}

/** Whether a function written in place runs now, in what reaches it, as far as the syntax says. */
function runsNow(fn) {
  const parent = fn.parent;
  if (parent.type === 'ReturnStatement') return true;
  if (FUNCTIONS.has(parent.type) && parent.body === fn) return true;
  if (parent.type === 'CallExpression') return bare(parent.callee) === fn || !LATER.has(lastName(parent.callee));
  return false;
}

/** Whether a branch always leaves the function or the block it is in: a `return` or a `throw`, alone or last in a block. */
function leaves(branch) {
  const last = branch?.type === 'BlockStatement' ? branch.body.at(-1) : branch;
  return last?.type === 'ReturnStatement' || last?.type === 'ThrowStatement';
}

/** How a path names a function written in place: by what runs it (`holdSized(…)`), or as the write a read returns. */
function inPlace(fn) {
  const parent = fn.parent;
  if (parent.type === 'CallExpression' && bare(parent.callee) !== fn) return `${lastName(parent.callee) ?? '(call)'}(…)`;
  if (parent.type === 'CallExpression') return '(called in place)';
  return '(returned)';
}

/**
 * The observes a module makes in its reports that a frame cannot deliver, each once, with the shortest path to it:
 * `[{ node, call, kind, path }]` — `kind` `own` (any observe in an observer's own report) or `phase` (the root
 * element, in the read phase).
 */
export function observesInReports(program) {
  const module = readModule(program);
  const found = new Map();
  const seen = new Set();
  /** Functions to read: each with its report's kind, the parameters the call fixed, and the path to it. */
  const queue = module.reports.map(({ fn, kind, by }) => ({ fn, kind, values: new Map(), path: [`${by}(${module.names.get(fn) ?? '…'})`] }));

  const read = ({ fn, kind, values, path }) => {
    const visit = (node) => {
      if (node !== fn && FUNCTIONS.has(node.type)) {
        if (runsNow(node)) queue.push({ fn: node, kind, values: new Map(), path: [...path, module.names.get(node) ?? inPlace(node)] });
        return;
      }
      // A branch on a parameter the call fixed: only the branch taken.
      if ((node.type === 'IfStatement' || node.type === 'ConditionalExpression') && fixedValue(node.test, values) !== undefined) {
        visit(node.test);
        const branch = fixedValue(node.test, values) ? node.consequent : node.alternate;
        if (branch) visit(branch);
        return;
      }
      if (node.type === 'LogicalExpression' && (node.operator === '&&' || node.operator === '||') && fixedValue(node.left, values) === (node.operator === '||')) return visit(node.left);
      // A guard on such a parameter that returns (`if (!observe) return;`): what follows it in its block is not
      // reached.
      if (node.type === 'BlockStatement') {
        for (const statement of node.body) {
          visit(statement);
          if (statement.type !== 'IfStatement') continue;
          const value = fixedValue(statement.test, values);
          if (value !== undefined && leaves(value ? statement.consequent : statement.alternate)) return;
        }
        return;
      }
      if (node.type === 'CallExpression') {
        const callee = bare(node.callee);
        const method = callee?.type === 'MemberExpression' ? nameOf(callee.property, callee.computed) : null;
        const observer = (method === 'observe' && module.holds(callee.object, 'ResizeObserver')) || (method === 'resume' && module.holds(callee.object, 'ResizeWatch'));
        if (observer && (kind === 'own' || isRoot(node.arguments[0])) && !found.has(node)) found.set(node, { node, call: `${method}()`, kind, path: path.join(' → ') });
        const target = module.resolve(node.callee);
        if (target && target !== fn) {
          const fixed = new Map();
          target.params.forEach((parameter, index) => {
            const { name, value } = parameterOf(parameter) ?? {};
            const argument = node.arguments[index];
            if (!name) return;
            if (argument?.type === 'Literal' && typeof argument.value === 'boolean') fixed.set(name, argument.value);
            else if (!argument && value !== undefined) fixed.set(name, value);
          });
          queue.push({ fn: target, kind, values: fixed, path: [...path, module.names.get(target) ?? '(function)'] });
        }
      }
      for (const child of childrenOf(node)) visit(child);
    };
    visit(fn.body ?? fn);
  };

  while (queue.length) {
    const next = queue.shift();
    const key = [next.fn.start ?? next.fn.range?.[0], next.kind, ...[...next.values].sort().map(([name, value]) => `${name}=${value}`)].join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    read(next);
  }
  return [...found.values()];
}

/** The rule, in ESLint's shape (`meta`, `create(context)`), which oxlint's JS plugins take. */
const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A resize report gives no element to a resize observer that the frame cannot deliver: it observes in the next read phase or frame callback.' },
    messages: { own: OWN, root: ROOT, stale: STALE },
    schema: allowlistSchema('observe-in-report.allowlist', 'src/'),
  },
  create(context) {
    const sites = allowlisted(context, 'observe-in-report.allowlist', SRC);
    if (sites.exempt) return {};
    return {
      'Program:exit'(program) {
        for (const { node, call, kind, path } of observesInReports(program)) {
          const what = bare(node.callee).property;
          sites.saw(what, call.replace('()', ''), kind === 'own' ? 'own' : 'root', { call, path });
        }
        sites.stale(program, 'stale');
      },
    };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { 'observe-in-report': rule },
};
