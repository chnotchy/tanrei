// The lint rule `tanrei/flat-parent`: an element's parent in the flat tree — its slot, else its parent, else its shadow
// root's host — is written once, `flatParent()` (src/primitives/flat-tree.ts), and every walk up the flat tree takes
// it, so that the walks agree on where a slotted element, or the top of a shadow root, goes next. The one walk that
// writes its own steps is the one that keeps each shadow root it crosses (src/primitives/follow.ts).
//
// Read from the syntax of every module of src/ (a test aside) but those two: a step to an element's slot before its
// parent is refused — `x.assignedSlot ?? …` or `x.assignedSlot || …` however it is laid out over lines,
// `x.assignedSlot ? x.assignedSlot : …`, and `if (x.assignedSlot) return x.assignedSlot`.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/flat-parent.test.mjs.
import { SRC, nameOf, under } from './sites.js';

/** The walks that step to an element's slot before its parent by themselves, and why each may. */
export const OWN_STEPS = new Map([
  ['primitives/flat-tree.ts', 'the step itself'],
  ['primitives/follow.ts', 'keeps every shadow root it crosses, to watch it'],
]);

/** Whether `node` reads `.assignedSlot` (`x.assignedSlot`, `x?.assignedSlot`, `x.assignedSlot!`). */
function readsSlot(node) {
  let at = node;
  while (at && (at.type === 'ChainExpression' || at.type === 'TSNonNullExpression' || at.type === 'ParenthesizedExpression')) at = at.expression;
  return at?.type === 'MemberExpression' && nameOf(at.property, at.computed) === 'assignedSlot';
}

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Every walk up the flat tree takes flatParent() (src/primitives/flat-tree.ts).' },
    messages: {
      step: "A walk up the flat tree steps to an element's slot by itself. Take `flatParent(element)` (src/primitives/flat-tree.ts) — its slot, else its parent, else its shadow root's host — so that every walk agrees on where a slotted element, or the top of a shadow root, goes next.",
    },
    schema: [],
  },
  create(context) {
    if (OWN_STEPS.has(under(SRC, context.filename))) return {};
    const report = (node) => context.report({ node, messageId: 'step' });
    return {
      LogicalExpression(node) {
        if ((node.operator === '??' || node.operator === '||') && readsSlot(node.left)) report(node);
      },
      ConditionalExpression(node) {
        if (readsSlot(node.test) && readsSlot(node.consequent)) report(node);
      },
      IfStatement(node) {
        if (!readsSlot(node.test)) return;
        const body = node.consequent.type === 'BlockStatement' && node.consequent.body.length === 1 ? node.consequent.body[0] : node.consequent;
        if (body.type === 'ReturnStatement' && readsSlot(body.argument)) report(node);
      },
    };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { 'flat-parent': rule },
};
