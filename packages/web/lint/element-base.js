// The lint rule `tanrei/element-base`: every element of this package draws its first frames at rest (MOT-3,
// docs/architecture/motion.md): it settles from each time it is connected until two frames after its first update, and
// nothing in it starts a transition meanwhile. That is written once, in the two base classes of
// src/primitives/element.ts, so an element has it by extending one of them — and a class that extends Lit's own does
// not. No element extends `LitElement` or `ReactiveElement` itself: each extends `TanreiElement` or
// `TanreiLightElement`.
//
// Read from the syntax of every module of src/ (a test aside) but the base's: a class whose `extends` names Lit's
// `LitElement` or `ReactiveElement` — by an import under any local name, or through a mixin (`extends Mixin(LitElement)`)
// — is refused. What settling does in the browsers is held by `src/primitives/motion.test.ts` and, over every fixture of
// every spec, by `src/first-frame-all.test.ts`; test/settling.test.mjs holds what the build writes for light-DOM elements.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/settling.test.mjs.
import { SRC, under } from './sites.js';

/** The base classes, where Lit's are extended once. */
const BASE = 'primitives/element.ts';

/** Lit's element classes, by the name each module exports. */
const LIT = new Set(['LitElement', 'ReactiveElement']);
const LIT_MODULES = /^(?:lit|lit-element|@lit\/reactive-element)(?:\/.*)?$/;

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'No element extends LitElement or ReactiveElement itself: each extends TanreiElement or TanreiLightElement (src/primitives/element.ts).' },
    messages: {
      base: 'An element extends `{{name}}` itself, and so does not settle (MOT-3): it may start a transition in its first frames. Extend `TanreiElement` (a shadow root) or `TanreiLightElement` (the light DOM) from src/primitives/element.ts, which settle every element once.',
    },
    schema: [],
  },
  create(context) {
    if (under(SRC, context.filename) === BASE) return {};
    /** Local names bound to Lit's classes by an import, with the name each is exported as. */
    const lit = new Map();
    const check = (node) => {
      if (!node.superClass) return;
      const visit = (at) => {
        if (!at || typeof at !== 'object') return;
        if (Array.isArray(at)) return at.forEach(visit);
        if (at.type === 'Identifier' && lit.has(at.name)) context.report({ node: at, messageId: 'base', data: { name: lit.get(at.name) } });
        // `lit.LitElement`, from `import * as lit from 'lit'`.
        if (at.type === 'MemberExpression' && at.object.type === 'Identifier' && lit.get(at.object.name) === '*' && !at.computed && LIT.has(at.property.name)) {
          context.report({ node: at, messageId: 'base', data: { name: at.property.name } });
          return;
        }
        for (const key of Object.keys(at)) if (key !== 'parent' && key !== 'range' && key !== 'loc') visit(at[key]);
      };
      visit(node.superClass);
    };
    return {
      ImportDeclaration(node) {
        if (!LIT_MODULES.test(node.source.value)) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportNamespaceSpecifier') lit.set(specifier.local.name, '*');
          else if (specifier.type === 'ImportSpecifier') {
            const imported = specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value;
            if (LIT.has(imported)) lit.set(specifier.local.name, imported);
          }
        }
      },
      ClassDeclaration: check,
      ClassExpression: check,
    };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { 'element-base': rule },
};
