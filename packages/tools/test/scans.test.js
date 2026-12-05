// The source scans, proven on throwaway trees: each rule must fail when it is broken.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';
import { checkCompatCode, checkRenamesRetired, checkRetiredTerms, checkWorkMarkers } from '../src/scans.js';
import { leavesNothingBehind, tempDir } from '../src/test-tmp.js';

leavesNothingBehind(after); // whatever tempDir() made is removed, and the file fails if something stays

function sandbox(files = {}) {
  const root = tempDir('scans');
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

test('the repository’s own markers and names are clean', () => {
  assert.deepEqual(checkWorkMarkers(), []);
  assert.deepEqual(checkRetiredTerms(), []);
  assert.deepEqual(checkCompatCode(), []);
});

test('a work marker says what is missing; one that carries a tag instead is refused', () => {
  const marked = (line) => checkWorkMarkers(sandbox({ 'packages/x/src/a.ts': `const a = 1;\n${line}\n` }));
  assert.deepEqual(marked('// TODO: build the drag handle'), []);
  assert.deepEqual(marked('// TODO build the drag handle'), []);
  // Kotlin's TODO("…") is a function call that says what is missing.
  assert.deepEqual(marked('TODO("build the drag handle")'), []);
  assert.match(marked('// FIXME(sample-entry): later')[0], /a\.ts:2: FIXME\(sample-entry\) — write what is missing instead of a tag/);
  assert.deepEqual(checkWorkMarkers(sandbox({ 'notes.md': 'TODO(sample-entry) in prose is not source' })), []);
});

test('a retired name is caught outside its allow list — NOTICE crediting the former typeface is how this rule was born', () => {
  const terms = JSON.stringify({ terms: [{ term: 'Geist', since: '2026-09-21', reason: 'the default typefaces changed', replacedBy: 'Inter', allow: ['.changeset/', 'CHANGELOG.md'] }] });
  const root = sandbox({ 'docs/governance/retired-terms.json': terms, NOTICE: 'Tanrei\n\nTypefaces: Geist Sans\n', '.changeset/fonts.md': 'were Geist', 'packages/web/CHANGELOG.md': 'Geist → Inter', 'src/a.ts': 'const geistless = 1;' });
  assert.deepEqual(checkRetiredTerms(root), ['NOTICE:3: "Geist" was retired on 2026-09-21 (the default typefaces changed) — now: Inter']);
});

test('a retired name that is the start of a longer, living name spares that name (notFollowedBy)', () => {
  const terms = JSON.stringify({ terms: [{ term: 'tanrei-fab', notFollowedBy: '-menu', since: '2026-09-27', reason: 'merged into the main action button', replacedBy: 'tanrei-main-action-button', allow: [] }] });
  const root = sandbox({ 'docs/governance/retired-terms.json': terms, 'src/a.ts': 'html`<tanrei-fab-menu></tanrei-fab-menu>`;\n', 'src/b.ts': 'html`<tanrei-fab></tanrei-fab>`;\n' });
  assert.deepEqual(checkRetiredTerms(root), ['src/b.ts:1: "tanrei-fab" was retired on 2026-09-27 (merged into the main action button) — now: tanrei-main-action-button']);
});

test('a retired name that is the end of a longer, living name spares that name (notPrecededBy)', () => {
  const terms = JSON.stringify({ terms: [{ term: 'icon-button', notPrecededBy: 'absorbs-', since: '2026-09-27', reason: 'Icon button is a form of Button', replacedBy: 'Button with an icon and no label', allow: [] }] });
  const root = sandbox({ 'docs/governance/retired-terms.json': terms, 'specs/a.json': '{ "note": "list-absorbs-icon-button" }\n', 'specs/b.json': '{ "component": "icon-button" }\n' });
  assert.deepEqual(checkRetiredTerms(root), ['specs/b.json:1: "icon-button" was retired on 2026-09-27 (Icon button is a form of Button) — now: Button with an icon and no label']);
});

test('every token the Figma renames record is a retired name, but a name given to another token or only given a step is living', () => {
  const renames = JSON.stringify({
    $comment: 'x',
    'tanrei/comp': { 'widget/gap/roomy': 'widget/gap/large', 'widget/gap/tight': 'widget/gap/small', 'widget/inset': 'widget/inset/medium' },
    'tanrei/sys': { 'halo/thickness': 'halo/width' },
    textStyles: { 'tanrei/typescale/note-big': 'tanrei/typescale/note', 'tanrei/typescale/note': 'tanrei/typescale/aside' },
  });
  const terms = JSON.stringify({ terms: [{ term: 'comp.widget.gap.roomy', since: '2026-11-19', reason: 'r', replacedBy: 'comp.widget.gap.large', allow: [] }, { term: 'typescale.note-big', since: '2026-09-22', reason: 'r', replacedBy: 'typescale.note', allow: [] }] });
  const root = sandbox({ 'design/figma/renames.json': renames, 'docs/governance/retired-terms.json': terms });
  assert.deepEqual(checkRenamesRetired(root), [
    'design/figma/renames.json: tanrei/comp "widget/gap/tight" was renamed to "widget/gap/small", but docs/governance/retired-terms.json has no term for comp.widget.gap.tight',
    'design/figma/renames.json: tanrei/sys "halo/thickness" was renamed to "halo/width", but docs/governance/retired-terms.json has no term for sys.halo.thickness',
  ]);
  assert.deepEqual(checkRenamesRetired(), []);
});

test('code kept for an old name or shape is refused in the packages and the specs; the platforms\' and Unicode\'s words are not', () => {
  const hits = (rel, line) => checkCompatCode(sandbox({ [rel]: `const a = 1;\n${line}\n` }));
  const refused = [
    ['packages/web/src/a.ts', '/** @deprecated Use `tone` instead. */'],
    ['packages/compose/tanrei/src/main/kotlin/A.kt', '@Deprecated("use tone") val kind = tone'],
    ['packages/flutter/lib/a.dart', '@deprecated'],
    ['packages/swiftui/Sources/Tanrei/A.swift', '@available(*, deprecated, renamed: "tone")'],
    ['packages/react-native/src/a.tsx', '// kept for compatibility with 0.1.0-next.0'],
    ['packages/web/src/b.ts', '// backward compatibility: read the old attribute too'],
    ['packages/web/src/c.ts', '// Backwards-compatible: accepts `variant` as well'],
    ['packages/web/src/d.ts', 'export const TanreiBadgeTone = TanreiTone; // alias for the old name'],
    ['packages/web/src/e.ts', '// a fallback for the renamed token'],
    ['specs/x.spec.json', '"description": "Deprecated alias, @deprecated, kept as a compat shim"'],
  ];
  for (const [rel, line] of refused) {
    const problems = hits(rel, line);
    assert.equal(problems.length, 1, `${rel}: ${line}`);
    assert.match(problems[0], new RegExp(`^${rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:2: .* — during 0\\.x nothing is kept for an old name or shape`));
  }
  const passed = [
    ['packages/react-native/src/a.tsx', 'const shadow = supportsBoxShadow() ? { boxShadow } : elevation.legacy;'],
    ['packages/web/test/b.ts', '// Legacy mode runs axe in the page itself'],
    ['packages/web/src/c.ts', '// decomposed for compatibility, so that a kana compares'],
    ['packages/tools/src/d.js', ' * read a system-wide token the component has no alias for'],
    ['packages/web/src/e.test.ts', '// The old name is no attribute: written on an element, it asks nothing.'],
    ['packages/compose/build.gradle.kts', 'sourceCompatibility = JavaVersion.VERSION_17'],
    ['packages/web/README.md', 'During the 0.x prereleases backward compatibility is not kept'],
    ['docs/a.js', '/** @deprecated */'],
  ];
  for (const [rel, line] of passed) assert.deepEqual(hits(rel, line), [], `${rel}: ${line}`);
});
