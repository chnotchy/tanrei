// The icon faces a test page embeds: each icon family cut down to the glyphs the components, the fixtures and the
// tests name (test/harness.ts, `testGlyphs()`, `iconCut()`), so a page embeds a small file instead of the 5.4 MB one
// — and a glyph the cut does not hold fails, never drawn as its letters or as an empty box.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { fixturesDocument, glyphsDrawn, iconFamilies, loadSpec, mountFixtures, presetFontFaces, testGlyphs } from '../test/harness.js';
import { rewrite } from '../test/frame-asked.js';
import { iconFont } from '../../tools/src/icon-font.js';
import { namingFont } from '../../tools/src/glyphs.js';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => fs.readFileSync(path.join(pkg, file), 'utf8');
const FAMILIES = ['Material Symbols Rounded', 'Material Symbols Outlined'];
/**
 * The most font a test page embeds, every face's file once: 300 KB. It was 5,350 KB with the full icon file (Inter,
 * Roboto Mono and Material Symbols Rounded, the default system's), and is 278 KB with the cut (m3-like's 268 KB).
 */
const PAGE_FONT_BUDGET = 300 * 1024;

/** The bytes of every font file a document embeds, each once (a text face is written twice: by script, and in a `noscript`). */
function embeddedFontBytes(html: string): number {
  const files = new Set([...html.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g), ...html.matchAll(/"data":"([A-Za-z0-9+/=]+)"/g)].map((m) => m[1]));
  return [...files].reduce((sum, data) => sum + Buffer.from(data, 'base64').byteLength, 0);
}

/** A glyph name of the icon set that the cut does not hold: the first of the full file's names it leaves out. */
async function uncutGlyph(): Promise<string> {
  const { names } = await testGlyphs();
  const name = [...(await iconFont(namingFont())).names()].sort().find((word) => !names.has(word));
  if (!name) throw new Error('the cut holds every glyph of the icon set');
  return name;
}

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

  test(`a test page embeds at most ${PAGE_FONT_BUDGET / 1024} KB of fonts, in the default system and in m3-like`, async () => {
    const button = loadSpec('button');
    for (const system of [undefined, 'm3-like']) {
      const bytes = embeddedFontBytes(await fixturesDocument(button, { icons: true, ...(system ? { system } : {}) }));
      test.info().annotations.push({ type: 'fonts', description: `${system ?? 'default'}: ${Math.round(bytes / 1024)} KB` });
      expect(bytes, `${system ?? 'the default system'}: the fonts a page embeds`).toBeLessThanOrEqual(PAGE_FONT_BUDGET);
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

test('a glyph the cut does not hold, drawn anyway, fails the mount as its name, never a blank box', async ({ page }) => {
  const name = await uncutGlyph();
  const button = loadSpec('button');
  await mountFixtures(page, button, { icons: true, fixtures: button.fixtures.filter((f) => f.id === 'filled-leading-icon') });
  const families = await iconFamilies(read('dist/tokens.css'), '');
  // Written after the document was built, as a component that drew a glyph it built from its state would write it.
  await rewrite(page.locator('[data-fixture="filled-leading-icon"] [slot="icon"]'), (el, word) => (el.textContent = word), name);
  await expect(glyphsDrawn(page, families)).rejects.toThrow(`"${name}"`);
});
