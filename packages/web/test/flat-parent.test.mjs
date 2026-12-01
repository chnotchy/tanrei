// An element's parent in the flat tree — its slot, else its parent, else its shadow root's host — is written once,
// `flatParent()` (src/primitives/flat-tree.ts), and every walk up the flat tree takes it, so that the walks agree on
// where a slotted element, or the top of a shadow root, goes next. The one walk that writes its own steps is the one
// that keeps each shadow root it crosses (src/primitives/follow.ts).
//
// The check is the lint rule `tanrei/flat-parent` (lint/flat-parent.js), run over src/ by `pnpm --filter @tanrei/web
// lint`: read from the syntax, it sees the step however it is laid out over lines. Held here: the package passes it,
// the two walks that may step by themselves do, and it refuses each way of writing the step.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { OWN_STEPS } from '../lint/flat-parent.js';
import { fileOf, fixture, lintPackage, pkg } from './oxlint.js';

test('every walk up the flat tree takes flatParent()', () => {
  const { diagnostics } = lintPackage();
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(flat-parent)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('the walks that step by themselves are the ones listed, and each still does', () => {
  for (const file of OWN_STEPS.keys()) assert.match(fs.readFileSync(path.join(pkg, 'src', file), 'utf8'), /\.assignedSlot \?\?/, `src/${file} steps to the slot itself: take it off the list if it no longer does`);
});

test('the step to the slot before the parent is refused however it is written; flatParent() passes', () => {
  const { root, run } = fixture('flat-parent', {
    'a/a.ts': `import { flatParent } from '../../primitives/flat-tree.js';
export function up(node: Element) {
  const one = node.assignedSlot ?? node.parentElement;
  const two = node.assignedSlot || node.parentNode;
  const three =
    node.assignedSlot
    ?? node.parentElement;
  const four = node.assignedSlot ? node.assignedSlot : node.parentElement;
  const five = node?.assignedSlot! ?? null;
  const six = flatParent(node);
  const seven = node.assignedSlot?.name ?? '';
  return [one, two, three, four, five, six, seven];
}
export function step(node: Element) {
  if (node.assignedSlot) return node.assignedSlot;
  return node.parentElement;
}
`,
  });
  const { diagnostics } = run();
  assert.deepEqual(diagnostics.map((d) => `${fileOf(d, root)}:${d.labels[0].span.line}`).sort(), ['a/a.ts:15', 'a/a.ts:3', 'a/a.ts:4', 'a/a.ts:6', 'a/a.ts:8', 'a/a.ts:9']);
  for (const { message } of diagnostics) assert.match(message, /flatParent\(element\)` \(src\/primitives\/flat-tree\.ts\)/);
});
