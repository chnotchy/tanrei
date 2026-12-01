// The lint rule `tanrei/layout-reads` (lint/layout-reads.js): a component reads no size or position itself, but
// through the "place once laid out" primitive (src/primitives/laid-out.ts), and the reads made before the rule are the
// lines of lint/layout-reads.allowlist, a list that only shrinks.
//
// Held here, by running oxlint as `pnpm --filter @tanrei/web lint` does:
//   - the components read exactly what the list holds: a read more is refused, and so is a line no read matches;
//   - every line names a file that is linted (a file gone, or a test, cannot hold a line no run would refuse);
//   - the package's config refuses a direct read in a file the list holds nothing for, and holds nothing against the
//     primitives (src/primitives/), which it lints too;
//   - a direct read is refused in every form (on any receiver, optional, by a string key, destructured), each time
//     with a message that names the primitive and says why; reading through the primitive passes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { tempDir } from '../../tools/src/test-tmp.js';
import { fileOf, fixture as lintFixture, lint, lintPackage, pkg } from './oxlint.js';

const ALLOWLIST = path.join(pkg, 'lint/layout-reads.allowlist');

/** Components of a test's own, linted by this rule alone with an allowlist of their own. */
const fixture = (sources, allowlist = '') => lintFixture('layout-reads', sources, { allowlist });

/** Each diagnostic as `<file>:<line> <the read named>`, the stale ones as `<file> stale`. */
const summary = (diagnostics, root) =>
  diagnostics
    .map((d) => {
      const file = fileOf(d, root);
      const stale = d.message.includes('than this file makes');
      return stale ? `${file} stale: ${d.message.match(/`[^`]+` in `[^`]+`/)[0]}` : `${file}:${d.labels[0].span.line} ${d.message.match(/reads `(\w+)`/)[1]}`;
    })
    .sort();

const DIRECT = `import { LitElement } from 'lit';
export class TanreiThing extends LitElement {
  measure(list: HTMLElement, rows: HTMLElement[]) {
    const height = list.offsetHeight;
    const width = this.renderRoot.querySelector('.row')?.clientWidth;
    const scrolled = list['scrollHeight'];
    const { offsetWidth } = list;
    const box = rows[0].getBoundingClientRect();
    const lines = rows.at(-1)!.getClientRects();
    return [height, width, scrolled, offsetWidth, box, lines, this.scrollWidth, globalThis.document.body.clientHeight];
  }
}
`;

const THROUGH_THE_PRIMITIVE = `import { LitElement } from 'lit';
import { LaidOut, readLayout } from '../../primitives/laid-out.js';
export class TanreiThing extends LitElement {
  private readonly rows = new LaidOut(() => this.place());
  place() {
    const list = this.renderRoot.querySelector<HTMLElement>('.list');
    const layout = list && this.rows.read(list);
    if (!layout) return;
    list.scrollTop = layout.height * 2 + layout.innerHeight - layout.overflowHeight + layout.box.top + layout.rects.length;
  }
  onPress(event: PointerEvent) {
    const track = readLayout(event.currentTarget as Element);
    return track ? (event.clientX - track.box.left) / track.width : 0;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.rows.stop();
  }
}
`;

test('the components read exactly what lint/layout-reads.allowlist holds: no read more, and no line no read matches', () => {
  const { report, diagnostics } = lintPackage();
  assert.ok(report.number_of_files > 300, `oxlint linted ${report.number_of_files} files of src`);
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(layout-reads)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('the primitives are linted and not held: they read the layout, and nothing is refused there', () => {
  const { diagnostics } = lint(['src/primitives']);
  assert.match(fs.readFileSync(path.join(pkg, 'src/primitives/laid-out.ts'), 'utf8'), /getBoundingClientRect\(/);
  assert.deepEqual(diagnostics.filter((d) => d.code === 'tanrei(layout-reads)'), []);
});

test('every line of the allowlist is "<file> <where> <read>" and names a component module that is linted', () => {
  const lines = fs
    .readFileSync(ALLOWLIST, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  assert.ok(lines.length > 0);
  const problems = [];
  for (const line of lines) {
    const [file, where, read, ...rest] = line.split(/\s+/);
    if (rest.length || !read) problems.push(`not three fields: ${line}`);
    else if (!/^(offset|client|scroll)(Height|Width)$|^getBoundingClientRect$|^getClientRects$/.test(read)) problems.push(`not a read the rule refuses: ${line}`);
    else if (file.endsWith('.test.ts') || !fs.existsSync(path.join(pkg, 'src/components', file))) problems.push(`names no linted file: ${line}`);
    else if (!where) problems.push(`no place: ${line}`);
  }
  assert.deepEqual(problems, []);
});

test("the package's config refuses a direct read in a file the allowlist holds nothing for", () => {
  const dir = tempDir('layout-reads-config');
  const file = path.join(dir, 'thing.ts');
  fs.writeFileSync(file, 'export const height = (element: HTMLElement) => element.offsetHeight;\n');
  const { status, diagnostics } = lint([file]);
  assert.equal(status, 1);
  assert.deepEqual(
    diagnostics.map((d) => d.code),
    ['tanrei(layout-reads)'],
  );
});

test('a direct read is refused in every form, on any receiver, with a message that names the primitive and why', () => {
  const { root, run } = fixture({ 'thing/thing.ts': DIRECT });
  const { status, diagnostics } = run();
  assert.equal(status, 1);
  assert.deepEqual(summary(diagnostics, root), [
    'thing/thing.ts:10 clientHeight',
    'thing/thing.ts:10 scrollWidth',
    'thing/thing.ts:4 offsetHeight',
    'thing/thing.ts:5 clientWidth',
    'thing/thing.ts:6 scrollHeight',
    'thing/thing.ts:7 offsetWidth',
    'thing/thing.ts:8 getBoundingClientRect',
    'thing/thing.ts:9 getClientRects',
  ]);
  for (const { message } of diagnostics) {
    assert.match(message, /src\/primitives\/laid-out\.ts/);
    assert.match(message, /new LaidOut\(/);
    assert.match(message, /not laid out yet .* reads 0/);
    assert.match(message, /only shrinks/);
  }
});

test('reading through the primitive passes', () => {
  const { run } = fixture({ 'thing/thing.ts': THROUGH_THE_PRIMITIVE });
  const { status, diagnostics } = run();
  assert.deepEqual(diagnostics, []);
  assert.equal(status, 0);
});

test('the allowlist: a listed read passes, a read more of the same is refused, and a line no read matches is refused', () => {
  const source = `export class TanreiThing extends HTMLElement {
  measure() {
    return this.offsetHeight + this.offsetHeight;
  }
  other() {
    return 0;
  }
}
`;
  const listed = (lines) => fixture({ 'thing/thing.ts': source }, lines.join('\n'));
  const exact = listed(['thing/thing.ts TanreiThing.measure offsetHeight', 'thing/thing.ts TanreiThing.measure offsetHeight']).run();
  assert.deepEqual(exact.diagnostics, []);

  const short = listed(['# a comment', 'thing/thing.ts TanreiThing.measure offsetHeight']);
  assert.deepEqual(summary(short.run().diagnostics, short.root), ['thing/thing.ts:3 offsetHeight']);

  const stale = listed(['thing/thing.ts TanreiThing.measure offsetHeight', 'thing/thing.ts TanreiThing.measure offsetHeight', 'thing/thing.ts TanreiThing.other clientWidth']);
  assert.deepEqual(summary(stale.run().diagnostics, stale.root), ['thing/thing.ts stale: `clientWidth` in `TanreiThing.other`']);

  // A line is the place it names: the same read listed for another member does not hold it.
  const elsewhere = listed(['thing/thing.ts TanreiThing.other offsetHeight', 'thing/thing.ts TanreiThing.other offsetHeight']);
  assert.deepEqual(summary(elsewhere.run().diagnostics, elsewhere.root), ['thing/thing.ts stale: `offsetHeight` in `TanreiThing.other`', 'thing/thing.ts:3 offsetHeight', 'thing/thing.ts:3 offsetHeight']);
});
