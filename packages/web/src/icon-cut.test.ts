// The icon faces a test page embeds: each icon family cut down to the glyphs the components, the fixtures and the
// tests name (test/harness.ts, `testGlyphs()`, `iconCut()`), the page's document and its test's file, and what the
// mounted page draws, so a page embeds a small file instead of the 5.4 MB one — and a glyph the cut does not hold
// fails, never drawn as its letters or as an empty box unnoticed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { expectUncutGlyphs, fileGlyphs, fixturesDocument, glyphsDrawn, glyphsSpelled, iconFamilies, loadSpec, mountFixtures, presetFontFaces, testGlyphs } from '../test/harness.js';
import { rewrite } from '../test/frame-asked.js';
import { iconFont } from '../../tools/src/icon-font.js';
import { namingFont } from '../../tools/src/glyphs.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => fs.readFileSync(path.join(pkg, file), 'utf8');
const FAMILIES = ['Material Symbols Rounded', 'Material Symbols Outlined'];
/**
 * The most font a test page embeds, every face's file once: 300 KB. It was 5,350 KB with the full icon file (Inter,
 * Roboto Mono and Material Symbols Rounded, the default system's), and is 278 KB with the cut (m3-like's 268 KB); a
 * page of the test file that spells the most names of its own (src/components/search/search.test.ts, 21) embeds 299 KB.
 */
const PAGE_FONT_BUDGET = 300 * 1024;

/** The bytes of every font file a document embeds, each once (a text face is written twice: by script, and in a `noscript`). */
function embeddedFontBytes(html: string): number {
  const files = new Set([...html.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g), ...html.matchAll(/"data":"([A-Za-z0-9+/=]+)"/g)].map((m) => m[1]));
  return [...files].reduce((sum, data) => sum + Buffer.from(data, 'base64').byteLength, 0);
}

/**
 * A glyph name of the icon set that this file's pages do not hold: the first of the full file's names, beginning with
 * a letter, that the tests' names and this file's leave out.
 */
async function uncutGlyph(): Promise<string> {
  const { names } = await testGlyphs();
  const own = new Set(await fileGlyphs(test.info().file));
  const name = [...(await iconFont(namingFont())).names()].sort().find((word) => /^[a-z]/.test(word) && !names.has(word) && !own.has(word));
  if (!name) throw new Error('the cut holds every glyph of the icon set');
  return name;
}

/** A name this file writes into a page after the mount: the page's faces hold it because the file spells it. */
const WRITTEN = 'kettle';

test.describe('the tests’ icon faces', () => {
  // What is read here is the harness's own files and font bytes, the same in every engine.
  test.skip(({ browserName }) => browserName !== 'chromium', 'reads the harness, not an engine');
  test.describe.configure({ timeout: 120_000 });

  test('hold every glyph the components, their fixtures and the tests name, each one glyph at both ends of FILL', async () => {
    const { names } = await testGlyphs();
    const listed: string[] = JSON.parse(read('src/generated/glyphs.json')).glyphs;
    expect(listed.filter((name) => !names.has(name)), 'glyphs.json names the cut leaves out').toEqual([]);
    for (const family of FAMILIES) {
      const css = await presetFontFaces([family]);
      const data = css.match(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/)?.[1];
      expect(data, `${family}: an embedded file`).toBeTruthy();
      const cut = await iconFont(Buffer.from(data!, 'base64'));
      const undrawn = [...names].filter((name) => [0, 1].some((FILL) => cut.glyphOf(name, { FILL }) === null));
      expect(undrawn, `${family}: names the cut draws no one glyph for`).toEqual([]);
    }
  });

  test(`a test page embeds at most ${PAGE_FONT_BUDGET / 1024} KB of fonts, in the default system and in m3-like — with the names of the test files that spell the most`, async () => {
    const button = loadSpec('button');
    // A page's icon faces hold its test file's own names too (`fileGlyphs()`): the largest are those of the files that
    // spell the most (measured over every test file: the most bytes are the most names' — 299 KB, in the default system).
    const files = fs.readdirSync(path.join(pkg, 'src'), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.test.ts'));
    const spelled = await Promise.all(files.map(async (file) => [file, await fileGlyphs(path.join(pkg, 'src', file))] as const));
    const most = spelled.sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b)).slice(0, 3);
    for (const system of [undefined, 'm3-like']) {
      const html = await fixturesDocument(button, { icons: true, ...(system ? { system } : {}) });
      const bytes = embeddedFontBytes(html);
      test.info().annotations.push({ type: 'fonts', description: `${system ?? 'default'}: ${Math.round(bytes / 1024)} KB` });
      expect(bytes, `${system ?? 'the default system'}: the fonts a page embeds`).toBeLessThanOrEqual(PAGE_FONT_BUDGET);
      // The same page, its icon face cut for another file's names.
      const [, family, data] = html.match(/font-family: '(Material Symbols [^']+)';[^}]*?url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/)!;
      const own = Buffer.from(data, 'base64').byteLength;
      for (const [file, glyphs] of most) {
        const theirs = embeddedFontBytes(await presetFontFaces([family], glyphs));
        test.info().annotations.push({ type: 'fonts', description: `${system ?? 'default'}, ${file} (${glyphs.length} names of its own): ${Math.round((bytes - own + theirs) / 1024)} KB` });
        expect(bytes - own + theirs, `${system ?? 'the default system'}: the fonts a page of ${file} embeds`).toBeLessThanOrEqual(PAGE_FONT_BUDGET);
      }
    }
  });

  test('a document that writes a glyph no source names, as a test builds one in script, is cut down to it too', async () => {
    const name = await uncutGlyph();
    const button = loadSpec('button');
    const fixture = { ...button.fixtures.find((f) => f.id === 'filled-leading-icon')!, id: 'built', slots: { icon: name } };
    const faces = [...(await fixturesDocument(button, { icons: true, fixtures: [fixture] })).matchAll(/font-family: 'Material Symbols [^']+';[^}]*?url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
    const drawn = await Promise.all(faces.map(async ([, data]) => (await iconFont(Buffer.from(data, 'base64'))).glyphOf(name)));
    expect(drawn.length, 'one icon face').toBe(1);
    expect(drawn[0], `the document's icon face draws "${name}"`).not.toBeNull();
  });
});

test.describe('a page mounted with icons', () => {
  const button = loadSpec('button');
  const leading = button.fixtures.filter((f) => f.id === 'filled-leading-icon');
  const slot = '[data-fixture="filled-leading-icon"] [slot="icon"]';

  test('draws a glyph its test writes after the mount under a name the test’s file spells, and fails nothing', async ({ page }) => {
    expect((await testGlyphs()).names.has(WRITTEN) || (await fileGlyphs(test.info().file)).includes(WRITTEN), `"${WRITTEN}" is held: the tests or this file name it`).toBe(true);
    await mountFixtures(page, button, { icons: true, fixtures: leading });
    const written = expectUncutGlyphs(page);
    const families = await iconFamilies(read('dist/tokens.css'), '');
    await rewrite(page.locator(slot), (el, word) => (el.textContent = word), WRITTEN);
    await glyphsDrawn(page, families);
    expect(written()).toEqual([]);
  });

  test('draws a name its document writes in another case — the icon set draws it as the glyph — and fails nothing', async ({ page }) => {
    // Neither the tests nor this file spell it so: the mount reads it from the page it drew.
    const name = await uncutGlyph();
    const capital = `${name[0].toUpperCase()}${name.slice(1)}`;
    const fixture = { ...leading[0], id: 'capital', slots: { icon: capital } };
    await mountFixtures(page, button, { icons: true, fixtures: [fixture] });
    const written = expectUncutGlyphs(page);
    const families = await iconFamilies(read('dist/tokens.css'), '');
    expect(await page.evaluate(glyphsSpelled, families), 'drawn as one glyph').toEqual([]);
    await expect(page.locator('[data-fixture="capital"] [slot="icon"]')).toHaveText(capital);
    expect(written()).toEqual([]);
  });

  test('fails a test that writes a glyph after the mount under a name no source gives, naming it — never drawn as its letters unnoticed', async ({ page }) => {
    const name = await uncutGlyph();
    await mountFixtures(page, button, { icons: true, fixtures: leading });
    // Kept, not failed: what this test reads is that the write is found.
    const written = expectUncutGlyphs(page);
    const families = await iconFamilies(read('dist/tokens.css'), '');
    // Written after the document was built, as a component that drew a glyph it built from its state would write it.
    await rewrite(page.locator(slot), (el, word) => (el.textContent = word), name);
    await expect.poll(written).toEqual([`"${name}" in document › span`]);
    await expect(glyphsDrawn(page, families)).rejects.toThrow(`"${name}"`);
  });

  test('fails a test whose component draws, after the mount, a glyph no source gives — in its shadow tree', async ({ page }) => {
    const name = await uncutGlyph();
    const rating = loadSpec('rating');
    await mountFixtures(page, rating, { icons: true, fixtures: rating.fixtures.filter((f) => f.id === 'value') });
    const written = expectUncutGlyphs(page);
    // A glyph prop given in script: the rating writes the name into its own shadow tree, once for each mark.
    await rewrite(page.locator('[data-fixture="value"] tanrei-rating'), (el, word) => el.setAttribute('icon', word), name);
    await expect.poll(() => written().length).toBeGreaterThan(0);
    expect(new Set(written())).toEqual(new Set([`"${name}" in tanrei-rating › span.glyph`]));
  });
});
