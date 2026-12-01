// The lint rule `tanrei/kept-focus`: a `focus()` that lands nowhere while the element, or what holds it, has an update
// to draw is kept until it has drawn (`TanreiElement`, src/primitives/element.ts). That is written once, in the base's
// `focus()`: an element says where its focus goes by overriding `delegateFocus()`, never `focus()` itself, so no
// element can lose the keeping by writing its own. Its own `blur()` gives a kept focus up: `super.blur()`, or
// `forgetKeptFocus()`. What a kept focus then does in the engines is held by `src/primitives/kept-focus.test.ts`.
//
// Read from the syntax of every module of src/ (a test aside): in a class that extends another, a member named
// `focus` (a method, an accessor or a field, with `override` written or not) is refused but in the base itself; a
// `delegateFocus()` that calls `super.focus()` is refused; a `blur()` that calls neither `super.blur()` nor
// `forgetKeptFocus()` is refused. A class that extends nothing is not an element: its `focus()` is its own.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/kept-focus.test.mjs.
import { SRC, memberName, nameOf, under } from './sites.js';

/** The base, where `focus()` is written once. */
const BASE = 'primitives/element.ts';

const MEMBERS = new Set(['MethodDefinition', 'PropertyDefinition', 'AccessorProperty']);

/** Whether a call in `node` is `super.<name>(…)`, or `<anything>.<name>(…)` / `<name>(…)` where `any` is set. */
function calls(node, name, { any = false } = {}) {
  let found = false;
  const visit = (at) => {
    if (found || !at || typeof at !== 'object') return;
    if (Array.isArray(at)) return at.forEach(visit);
    if (at.type === 'CallExpression') {
      const callee = at.callee.type === 'ChainExpression' ? at.callee.expression : at.callee;
      if (callee.type === 'MemberExpression' && nameOf(callee.property, callee.computed) === name && (any || callee.object.type === 'Super')) found = true;
      if (any && callee.type === 'Identifier' && callee.name === name) found = true;
    }
    for (const key of Object.keys(at)) if (key !== 'parent' && key !== 'range' && key !== 'loc') visit(at[key]);
  };
  visit(node);
  return found;
}

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'focus() is written once, in TanreiElement: an element overrides delegateFocus() instead, and its blur() gives up a kept focus.' },
    messages: {
      focus:
        '`focus()` is written once, in the base (`TanreiElement`, src/primitives/element.ts): a focus that lands nowhere while the element, or what holds it, has an update to draw is kept until it has drawn. An element says where its focus goes by overriding the protected `delegateFocus()`, never `focus()` itself, so that no element loses the keeping by writing its own.',
      superFocus:
        "A `delegateFocus()` that falls back to the host goes through the base's `delegateFocus()` (`super.delegateFocus(options)`), never HTMLElement's `focus()`: `super.focus()` here calls the base's `focus()`, which calls this again.",
      blur: "An element's own `blur()` gives up a focus kept until it has drawn: call `super.blur()`, or `this.forgetKeptFocus()` (src/primitives/element.ts).",
    },
    schema: [],
  },
  create(context) {
    if (under(SRC, context.filename) === BASE) return {};
    const check = (node) => {
      if (!MEMBERS.has(node.type) || node.static) return;
      const owner = node.parent?.parent;
      if (!owner?.superClass) return;
      const name = memberName(node);
      if (name === 'focus') context.report({ node: node.key, messageId: 'focus' });
      else if (name === 'delegateFocus' && calls(node.value, 'focus')) context.report({ node: node.key, messageId: 'superFocus' });
      else if (name === 'blur' && !calls(node.value, 'blur') && !calls(node.value, 'forgetKeptFocus', { any: true })) context.report({ node: node.key, messageId: 'blur' });
    };
    return { MethodDefinition: check, PropertyDefinition: check, AccessorProperty: check };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { 'kept-focus': rule },
};
