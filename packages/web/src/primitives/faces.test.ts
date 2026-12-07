// What measures text measures it again once the face it asked for has arrived (src/primitives/faces.ts), even where the
// set of fonts never says so. WebKit on Linux fires no `loadingdone` for a face that was already loading when the
// listener was added; there a marquee text kept the width of its fallback face. The race is played here the same in
// every engine:
//   - a face starts loading before the components are connected, and its file is held back until the test lets it go;
//   - the `loadingdone` that names it is stopped before any listener of the package hears it — the event WebKit leaves
//     out, left out everywhere;
//   - the components are connected, and measure their text in the fallback face — the same font drawn 1.4 times as
//     large (`size-adjust`), embedded and loaded first, so that the two widths differ alike on every machine (a
//     system's own monospace face was 256 px where Inter drew 251 on Linux);
//   - the face is let go: `document.fonts.ready` resolves, and every measurement must be the face's.
// The face (Inter) covers letters only, so a line of digits — the breadcrumbs' own probe of a line, which an observer of
// sizes watches — is drawn in the fallback face throughout and cannot report the face's arrival on its own.
//
// A face that a script made from its bytes, loaded, and then added to the set of fonts (`document.fonts.add()`) arrives
// with no event in any engine: it was never loading in the set. Taken out again (`delete()`, `clear()`), it leaves with
// none either. Each changes the face every text of its family is drawn in all the same.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';

const pkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file: string) => fs.readFileSync(path.join(pkg, file), 'utf8');

/** The address the test's page is served at, and its late face's file. */
const PAGE = 'http://faces.test/';
const FACE_FILE = `${PAGE}late.woff2`;
const FAMILY = 'Tanrei Late';
/** The fallback: the same font, embedded and loaded before the race, drawn 1.4 times as large. */
const WIDE = 'Tanrei Wide';
/** Latin letters only: no digit is drawn in the face. */
const LETTERS = 'U+0041-005A, U+0061-007A';

function interFile() {
  const dir = path.join(pkg, 'node_modules/@fontsource-variable/inter/files');
  const file = fs.readdirSync(dir).find((f) => f.includes('latin-wght-normal') && f.endsWith('.woff2'));
  if (!file) throw new Error('Inter variable font not found; run pnpm install');
  return fs.readFileSync(path.join(dir, file));
}

/** Stops every `loadingdone` that names the late face, before any later listener of the set of fonts hears it. */
const SWALLOW_LOADINGDONE = (family: string) => {
  document.fonts.addEventListener('loadingdone', (event) => {
    const faces = (event as Event & { fontfaces?: readonly FontFace[] }).fontfaces ?? [];
    if (faces.some((face) => face.family.replace(/["']/g, '') === family)) event.stopImmediatePropagation();
  });
};

const MARKUP = `
  <tanrei-marquee-text id="marquee" style="inline-size: 160px">Sideways scrolling headline text</tanrei-marquee-text>
  <tanrei-description-list id="list"><dl><div><dt>Shipping address</dt><dd>Kyoto</dd></div><div><dt>Order</dt><dd>Open</dd></div></dl></tanrei-description-list>
  <tanrei-breadcrumbs id="trail"><a href="#home">Home</a><a href="#library">Library</a><span>Typography</span></tanrei-breadcrumbs>
  <div style="inline-size: fit-content"><tanrei-chat-composer id="composer" label="Message" send-label="Send" placeholder="Write what you want every member of the planning group to read"></tanrei-chat-composer></div>`;

/** The components the markup connects. */
const TAGS = ['tanrei-marquee-text', 'tanrei-description-list', 'tanrei-breadcrumbs', 'tanrei-chat-composer'];

/** The page: the tokens, the fallback face embedded, the package's bundle; every text asks for the face first. */
const pageHtml = (font: Buffer) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${read('dist/tokens.css')}</style>
  <style>@font-face { font-family: "${WIDE}"; src: url(data:font/woff2;base64,${font.toString('base64')}) format("woff2"); size-adjust: 140%; }
  :root { --tanrei-ref-typeface-plain: "${FAMILY}", "${WIDE}"; } body { font-family: "${FAMILY}", "${WIDE}"; line-height: 1.5; }</style></head>
  <body><main id="host"></main><script type="module">${read('dist/tanrei.bundle.js')}</script></body></html>`;

/** What each component measured, and what the same component measures when it is connected now. */
const readings = (page: Page) =>
  page.evaluate(async () => {
    const marquee = document.getElementById('marquee')! as HTMLElement & { textWidth: number };
    const text = marquee.shadowRoot!.querySelector('.text')!;
    const list = document.getElementById('list')!;
    const trail = document.getElementById('trail')!;
    const composer = document.getElementById('composer')!;
    const sizer = (el: Element) => (el.shadowRoot!.querySelector('.sizer') as SVGElement).style.inlineSize;
    const width = (el: Element) => Math.round(el.getBoundingClientRect().width * 10) / 10;
    // The same list, trail and chat composer (in a fit-content box, as wide as its placeholder), connected now: what
    // they measure is what the face draws.
    const fresh = document.createElement('div');
    fresh.innerHTML =
      list.outerHTML.replace('id="list"', '') + trail.outerHTML.replace('id="trail"', '') + composer.parentElement!.outerHTML.replace('id="composer"', '');
    document.body.append(fresh);
    const [freshList, freshTrail, freshBox] = [...fresh.children] as [Element, Element, Element];
    const freshComposer = freshBox.firstElementChild!;
    await Promise.all([freshList, freshTrail, freshComposer].map((el) => (el as unknown as { updateComplete: Promise<unknown> }).updateComplete));
    // The chat composer measures in the turn of its render and in the frames its parts are first reported in: read once
    // its width has stayed the same for two frames.
    let was = -1;
    for (let frame = 0, same = 0; frame < 60 && same < 2; frame++) {
      await new Promise((done) => requestAnimationFrame(done));
      const now = width(freshComposer);
      same = frame >= 3 && now === was ? same + 1 : 0;
      was = now;
    }
    const out = {
      marquee: { measured: Math.round(marquee.textWidth * 10) / 10, drawn: width(text) },
      list: { measured: list.getAttribute('data-stacks-below'), drawn: freshList.getAttribute('data-stacks-below') },
      trail: { measured: sizer(trail), drawn: sizer(freshTrail) },
      composer: { measured: width(composer), drawn: width(freshComposer) },
    };
    fresh.remove();
    return out;
  });

type Readings = Awaited<ReturnType<typeof readings>>;

/** Every component measured what the face (or the fallback) draws now; each one that did not is named. */
function expectMeasuredAsDrawn(now: Readings, when: string) {
  expect.soft(now.marquee.measured, `${when}: the marquee text measured its text as it is drawn`).toBe(now.marquee.drawn);
  expect.soft(now.list.measured, `${when}: the description list measured its widest term as it is drawn`).toBe(now.list.drawn);
  expect.soft(now.trail.measured, `${when}: the breadcrumbs measured their levels as they are drawn`).toBe(now.trail.drawn);
  expect.soft(now.composer.measured, `${when}: the chat composer measured its placeholder as it is drawn`).toBe(now.composer.drawn);
}

test.describe('FacesWatch', () => {
  test('a text measured while its face loads is measured again once the faces are ready, though no loadingdone says so', async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    const font = interFile();
    const html = pageHtml(font);
    await page.addInitScript(SWALLOW_LOADINGDONE, FAMILY);
    await page.route(PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await page.route(FACE_FILE, async (route) => {
      await held;
      await route.fulfill({ contentType: 'font/woff2', body: font });
    });
    await page.goto(PAGE);

    const before = await page.evaluate(
      async ({ markup, tags, family, wide, url, letters }) => {
        await document.fonts.load(`16px "${wide}"`, 'a0');
        await document.fonts.ready;
        await Promise.all(tags.map((tag) => customElements.whenDefined(tag)));
        const face = new FontFace(family, `url(${url})`, { unicodeRange: letters });
        document.fonts.add(face);
        void face.load();
        const status = document.fonts.status;
        document.getElementById('host')!.innerHTML = markup;
        const hosts = ['marquee', 'list', 'trail', 'composer'].map((id) => document.getElementById(id) as unknown as { updateComplete: Promise<unknown> });
        await Promise.all(hosts.map((host) => host.updateComplete));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return { status, faceStatus: face.status, statusAfter: document.fonts.status };
      },
      { markup: MARKUP, tags: TAGS, family: FAMILY, wide: WIDE, url: FACE_FILE, letters: LETTERS },
    );
    expect(before, 'the components were connected and measured while the face was loading').toEqual({ status: 'loading', faceStatus: 'loading', statusAfter: 'loading' });

    const fallback = await readings(page);
    // The race happened: what was measured is the fallback face's, not the face's (the face is not there yet, so the
    // fresh copies measure the fallback too — compared after the face arrives below).
    release();
    await page.evaluate(async (family) => {
      await Promise.all([...document.fonts].filter((face) => face.family.replace(/["']/g, '') === family).map((face) => face.loaded));
      await document.fonts.ready;
      // The components measure again in the `ready` callback, and a list or a trail writes what differs in a frame.
      await new Promise((done) => setTimeout(done, 0));
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, FAMILY);
    const after = await readings(page);

    // The face draws the text narrower than the fallback did: each component had a fallback measurement to replace.
    expect(after.marquee.drawn, 'the face draws the marquee text narrower than its fallback').toBeLessThan(fallback.marquee.measured - 10);
    expect(after.list.drawn, 'the face draws the widest term narrower than its fallback').not.toBe(fallback.list.measured);
    expect(after.trail.drawn, 'the face draws the trail narrower than its fallback').not.toBe(fallback.trail.measured);
    expect(after.composer.drawn, 'the face draws the placeholder narrower than its fallback').toBeLessThan(fallback.composer.measured - 10);
    // And every component measured it again.
    expectMeasuredAsDrawn(after, 'once the face arrived');
  });

  test('a text is measured again when a script adds a face it has already loaded, and when it takes the face out', async ({ page }) => {
    const font = interFile();
    const html = pageHtml(font);
    await page.route(PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await page.goto(PAGE);

    await page.evaluate(async ({ markup, tags, wide }) => {
      await document.fonts.load(`16px "${wide}"`, 'a0');
      await document.fonts.ready;
      await Promise.all(tags.map((tag) => customElements.whenDefined(tag)));
      document.getElementById('host')!.innerHTML = markup;
      const hosts = ['marquee', 'list', 'trail', 'composer'].map((id) => document.getElementById(id) as unknown as { updateComplete: Promise<unknown> });
      await Promise.all(hosts.map((host) => host.updateComplete));
      // Long past the measurement and the frames after it: the face is added to a page at rest.
      for (let frame = 0; frame < 10; frame++) await new Promise((done) => requestAnimationFrame(done));
    }, { markup: MARKUP, tags: TAGS, wide: WIDE });
    const fallback = await readings(page);
    expectMeasuredAsDrawn(fallback, 'in the fallback face');

    /** Runs `change` on the page's set of fonts, and waits until the components could have measured again. */
    const change = (what: 'add' | 'delete') =>
      page.evaluate(
        async ({ what, family, bytes, letters }) => {
          const kept = window as unknown as { addedFace?: FontFace };
          if (what === 'add') {
            const data = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
            const face = new FontFace(family, data, { unicodeRange: letters });
            await face.load();
            const loaded = face.status;
            kept.addedFace = face;
            document.fonts.add(face);
            for (let frame = 0; frame < 3; frame++) await new Promise((done) => requestAnimationFrame(done));
            return loaded;
          }
          document.fonts.delete(kept.addedFace!);
          for (let frame = 0; frame < 3; frame++) await new Promise((done) => requestAnimationFrame(done));
          return 'deleted';
        },
        { what, family: FAMILY, bytes: font.toString('base64'), letters: LETTERS },
      );

    expect(await change('add'), 'the face had loaded before it was added').toBe('loaded');
    const added = await readings(page);
    expect(added.marquee.drawn, 'the added face draws the marquee text narrower than its fallback').toBeLessThan(fallback.marquee.drawn - 10);
    expect(added.list.drawn, 'the added face draws the widest term narrower than its fallback').not.toBe(fallback.list.drawn);
    expect(added.trail.drawn, 'the added face draws the trail narrower than its fallback').not.toBe(fallback.trail.drawn);
    expect(added.composer.drawn, 'the added face draws the placeholder narrower than its fallback').toBeLessThan(fallback.composer.drawn - 10);
    expectMeasuredAsDrawn(added, 'once the face was added');

    await change('delete');
    const deleted = await readings(page);
    expect(deleted.marquee.drawn, 'the fallback draws the marquee text again').toBe(fallback.marquee.drawn);
    expect(deleted.composer.drawn, 'the fallback draws the placeholder again').toBe(fallback.composer.drawn);
    expectMeasuredAsDrawn(deleted, 'once the face was taken out');
  });

  test('the set of fonts has its own methods back once no component that measures text is connected', async ({ page }) => {
    await page.route(PAGE, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: pageHtml(interFile()) }));
    await page.goto(PAGE);
    const methods = await page.evaluate(async ({ markup, tags }) => {
      await Promise.all(tags.map((tag) => customElements.whenDefined(tag)));
      const own = () => ['add', 'delete', 'clear'].filter((name) => Object.prototype.hasOwnProperty.call(document.fonts, name));
      const host = document.getElementById('host')!;
      const before = own();
      host.innerHTML = markup;
      const connected = own();
      host.replaceChildren();
      const disconnected = own();
      // A script that stands in front of `add` while the components are connected keeps its method when they leave,
      // and still reaches the set's own.
      host.innerHTML = markup;
      const theirs = document.fonts.add;
      let called = 0;
      document.fonts.add = function (this: FontFaceSet, face: FontFace) {
        called++;
        return theirs.call(this, face);
      };
      const stoodInFront = document.fonts.add;
      host.replaceChildren();
      const kept = document.fonts.add === stoodInFront;
      const face = new FontFace('Tanrei Unused', 'local(Tanrei Unused)');
      document.fonts.add(face);
      return { before, connected, disconnected, kept, called, added: document.fonts.has(face) };
    }, { markup: MARKUP, tags: TAGS });
    expect(methods).toEqual({
      before: [],
      connected: ['add', 'delete', 'clear'],
      disconnected: [],
      kept: true,
      called: 1,
      added: true,
    });
  });
});
