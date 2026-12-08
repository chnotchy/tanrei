// <tanrei-dialog>, driven by specs/dialog.spec.json: a test's title cites each behaviour id
// it checks, every fixture has a baseline (the 640 × 640 window, 360 × 640 for the compact ones, since the dialog and
// its scrim are in the top layer), and every value is read back from the tokens — never from a number written here.
// DLG-29: the product's ARIA on the host is tested with every other control's, in every engine, in
// src/primitives/delegated-aria.test.ts.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { buildSync } from 'esbuild';
import { watchTransitions, transitionsRun } from '../../../test/transitions.js';
import { appearProbe, bezierOf, expectAppearStart, expectExitEnd, expectSlideExitEnd, expectSlidOnly, resolveEasing, sheetProbe, slidOut } from '../../../test/appear.js';
import { type Frames, type Probe, expectAnimated, expectNoFlicker, freezeFirstFrame, sampleFrames } from '../../../test/frames.js';
import { EVERY_ANIMATION, expectFromNextFrame, motionEnded } from '../../../test/motions.js';
import { entrances, expectDrawnFromFirstFrame, loadOpen } from '../../../test/mounted-open.js';
import { expectScrimTakenAwayAtClose } from '../../../test/scrim-at-close.js';
import { type DocumentOptions, type Fixture, type FixtureItem, type MountOptions, dialogWindow, fixturesDocument, iconFaceArrives, innerStrokeAtEdges, loadSpec, mountFixtures, resolveColor, resolveToken, tab, tabTo, rootTokens, withoutIconFont, isRobotoMonoGlyphWarning } from '../../../test/harness.js';
import { expectBaseline } from '../../../test/baseline.js';
import { expectGlyphsHeldBack } from '../../../test/held-glyphs.js';
import { contrastChecked } from '../../../test/contrast-checked.js';
import { countDrawnFrames, drawnErrors, drawnSince, lateLabelFace } from '../../../test/label-faces.js';

const spec = loadSpec('dialog');
type P = Page;
const WIDE = dialogWindow('basic');
const COMPACT = dialogWindow('compact');
const host = (page: P, id: string) => page.locator(`[data-fixture="${id}"] > tanrei-dialog`);
const dialog = (page: P, id: string) => host(page, id).locator('dialog');
const action = (page: P, id: string, label: string) => host(page, id).locator('tanrei-button', { hasText: label });
const css = (locator: Locator, property: string, pseudo?: string) =>
  locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? undefined).getPropertyValue(p as string), [property, pseudo ?? null] as const);
const token = (page: P, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const T = (name: string) => `--tanrei-comp-dialog-${name}`;
const bounds = async (locator: Locator) => (await locator.boundingBox())!;
const override = (page: P, vars: Record<string, string>) => rootTokens(page, vars);
const resolveShadow = (page: P, name: string) =>
  page.evaluate((n) => {
    const probe = document.createElement('div');
    probe.style.cssText = `position:absolute;visibility:hidden;box-shadow:var(${n})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).boxShadow;
    probe.remove();
    return value;
  }, name);
/** What debug builds report: warnings and errors, by the behaviour id they end with. */
function reports(page: P) {
  const seen: { type: string; text: string }[] = [];
  page.on('console', (message) => {
    if ((message.type() === 'warning' || message.type() === 'error') && !isRobotoMonoGlyphWarning(message)) seen.push({ type: message.type(), text: message.text() });
  });
  return seen;
}
const isOpen = (page: P, id: string) => dialog(page, id).evaluate((el) => (el as HTMLDialogElement).open);
/** The deepest focused element: its id, a dialog's `dialog`, or its text. */
const focused = (page: P) =>
  page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (!active) return null;
    if (active.localName === 'dialog') return 'dialog';
    return active.id || (active.getRootNode() as ShadowRoot).host?.textContent?.trim() || active.localName;
  });

const act = (content: string, props: FixtureItem['props'] = {}): FixtureItem => ({ kind: 'action', props, content });
const CANCEL_DISCARD = [act('Cancel', { dismissive: true }), act('Discard', { confirming: true })];
/** A closed dialog fixture with an opener button before it; every cancel, close and action is logged. */
const f = (id: string, props: Fixture['props'] = {}, extra: Partial<Fixture> = {}): Fixture => ({
  id,
  props: { headline: 'Discard draft?', supportingText: 'The message you were writing will be deleted from this device.', ...props },
  items: CANCEL_DISCARD,
  ...extra,
});
/** The spec's own fixture, closed, so that a test opens it. */
const closed = (id: string): Fixture => {
  const fixture = spec.fixtures.find((fx) => fx.id === id)!;
  return { ...fixture, props: { ...fixture.props, open: false } };
};
async function mount(page: P, fixtures: Fixture[], window = WIDE, system?: string, more: Pick<DocumentOptions, 'motion'> & Pick<MountOptions, 'reducedMotion'> = {}) {
  await page.setViewportSize(window);
  await mountFixtures(page, spec, { icons: true, fixtures, system, ...more });
  await page.evaluate(() => {
    const log: string[] = ((window as any).log = []);
    for (const d of document.querySelectorAll<any>('tanrei-dialog')) {
      if (d.parentElement?.closest('tanrei-dialog')) continue; // a nested one is opened by its test
      const id = d.closest('[data-fixture]')?.dataset.fixture ?? d.id;
      d.insertAdjacentHTML('beforebegin', `<button id="open-${id}">Open ${id}</button>`);
      document.getElementById(`open-${id}`)!.addEventListener('click', () => (d.open = true));
      d.addEventListener('cancel', () => log.push(`${id}:cancel`));
      d.addEventListener('close', () => log.push(`${id}:close`));
      for (const b of d.querySelectorAll('[slot="actions"]')) b.addEventListener('click', () => log.push(`${id}:${b.textContent.trim()}`));
    }
  });
}
const log = (page: P) => page.evaluate(() => (window as any).log as string[]);
async function open(page: P, id: string) {
  await page.locator(`#open-${id}`).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => isOpen(page, id)).toBe(true);
  // Measured once the enter motion is over.
  await dialog(page, id).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}
const close = (page: P, id: string) => host(page, id).evaluate((el: any) => (el.open = false));
/** The Tab order inside an open dialog, from the dialog itself. */
async function tabOrder(page: P, id: string, count: number) {
  await dialog(page, id).evaluate((el) => (el as HTMLElement).focus());
  const order: string[] = [];
  for (let i = 0; i < count; i++) {
    await tab(page);
    order.push((await focused(page)) as string);
  }
  return order;
}

test.describe('presentation and focus', () => {
  test('DLG-2, DLG-13: opened at the end of a task that outlasts its motions, it appears and the element marked for focus takes its focused colors from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where opening took longer than the
    // marked action's state motion lasts, the action was drawn focused at once, with no frame of its colors changing.
    await mount(page, [closed('basic')]);
    await tabTo(page, page.locator('#open-basic'));
    const marked = `(el) => { el.querySelector('tanrei-button')?.setAttribute('autofocus', ''); el.open = true; }`;
    await expectFromNextFrame(host(page, 'basic'), marked, ['tanrei-dialog dialog.container opacity', 'tanrei-button button background-color'], 'opened', { firstShowing: true });
  });

  test('DLG-4, DLG-13: closed at the end of a task that outlasts its motions, it fades out over its scrim and the opener takes its focused colors back from the first frame drawn after that task', async ({ page }) => {
    // WebKit dates a transition begun in a task from the frame drawn before it: where closing took longer than the
    // colors' state motion lasts, the action focus left and the opener focus went back to were drawn at their end at once.
    await mount(page, [closed('basic')]);
    await page.locator('#open-basic').evaluate((el) => {
      el.insertAdjacentHTML('afterend', '<tanrei-button id="opener-basic">Open</tanrei-button>');
      el.nextElementSibling!.addEventListener('click', () => ((el.parentElement!.querySelector('tanrei-dialog') as HTMLElement & { open: boolean }).open = true));
    });
    await tabTo(page, page.locator('#opener-basic'));
    await host(page, 'basic').evaluate((el: HTMLElement & { open: boolean }) => {
      el.querySelector('tanrei-button')?.setAttribute('autofocus', '');
      el.open = true;
    });
    await motionEnded(page);
    // The scrim's fade is named as the container's in WebKit (its pseudo-element is not reported), so it is not named
    // here; every motion begun is held to its start all the same.
    await expectFromNextFrame(host(page, 'basic'), '(el) => { el.open = false; }', ['tanrei-dialog dialog.container opacity', 'tanrei-button button background-color'], 'closed');
  });

  test('DLG-1: opening presents it in the top layer over the scrim of its color, makes everything else inert and holds the page’s scroll until it closes', async ({ page }) => {
    await mount(page, [f('d')]);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="block-size: 3000px"></div><button id="elsewhere">Elsewhere</button>'));
    await open(page, 'd');
    expect(await dialog(page, 'd').evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await css(dialog(page, 'd'), 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    // The whole window: a point at the corner is the scrim (the dialog's backdrop), not the page.
    expect(await page.evaluate(() => document.elementFromPoint(2, 2)?.localName)).toBe('tanrei-dialog');
    await page.locator('#elsewhere').evaluate((el) => (el as HTMLElement).focus());
    expect(await focused(page)).not.toBe('elsewhere');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    await close(page, 'd');
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible');
    await page.locator('#elsewhere').evaluate((el) => (el as HTMLElement).focus());
    expect(await focused(page)).toBe('elsewhere');
  });

  test('DLG-2: focus goes to the element marked autofocus, or to the dialog itself; the next Tab reaches the first focusable element', async ({ page }) => {
    await mount(page, [f('plain'), f('marked', {}, { content: '<input id="field" aria-label="Name" autofocus>' })]);
    await open(page, 'plain');
    expect(await focused(page)).toBe('dialog');
    await tab(page);
    expect(await focused(page)).toBe('Cancel');
    await close(page, 'plain');
    await open(page, 'marked');
    expect(await focused(page)).toBe('field');
  });

  test('DLG-3: focus stays inside — Tab from the last goes to the first, Shift+Tab from the first to the last', async ({ page }) => {
    await mount(page, [f('d', {}, { content: '<input id="field" aria-label="Name">' })]);
    await open(page, 'd');
    expect(await tabOrder(page, 'd', 4)).toEqual(['field', 'Cancel', 'Discard', 'field']);
    await tab(page, { back: true });
    expect(await focused(page)).toBe('Discard');
    // From the dialog itself, Shift+Tab goes to the last.
    await dialog(page, 'd').evaluate((el) => (el as HTMLElement).focus());
    await tab(page, { back: true });
    expect(await focused(page)).toBe('Discard');
  });

  test('DLG-4: closing returns focus to the element that had it, or — when that is gone — leaves none inside the dialog', async ({ page }) => {
    await mount(page, [f('d')]);
    await open(page, 'd');
    await close(page, 'd');
    await expect(page.locator('#open-d')).toBeFocused();
    await open(page, 'd');
    await page.locator('#open-d').evaluate((el) => el.remove());
    await close(page, 'd');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('body');
  });

  test('DLG-5: while dismissible, Escape, back and a press on the scrim fire cancel once and it closes unless cancel is prevented; closedby none ignores them; close follows every close', async ({ page }) => {
    await mount(page, [f('d'), f('fixed', { dismissible: false })]);
    await open(page, 'd');
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await expect(host(page, 'd')).not.toHaveAttribute('open');
    await open(page, 'd');
    await page.mouse.click(4, 4); // the scrim
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await open(page, 'd');
    // The platform's back: a close request without a key, which reaches the native dialog as cancel.
    await dialog(page, 'd').evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })));
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await log(page)).toEqual(['d:cancel', 'd:close', 'd:cancel', 'd:close', 'd:cancel', 'd:close']);
    // Cancelled: it stays open.
    await page.evaluate(() => document.querySelector('[data-fixture="d"] tanrei-dialog')!.addEventListener('cancel', (e) => e.preventDefault()));
    await open(page, 'd');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    expect(await isOpen(page, 'd')).toBe(true);
    expect((await log(page)).slice(6)).toEqual(['d:cancel', 'd:cancel', 'd:cancel']);
    // A press that starts inside the dialog and ends on the scrim is not a press on the scrim.
    const box = await bounds(dialog(page, 'd'));
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(4, 4);
    await page.mouse.up();
    expect((await log(page)).length).toBe(9);
    await close(page, 'd');
    // Not dismissible: nothing.
    await open(page, 'fixed');
    await page.keyboard.press('Escape');
    await page.mouse.click(4, 4);
    await dialog(page, 'fixed').evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(await isOpen(page, 'fixed')).toBe(true);
    expect((await log(page)).filter((e) => e.startsWith('fixed'))).toEqual([]);
    await expect(host(page, 'fixed')).toHaveAttribute('closedby', 'none');
  });

  test('DLG-5: back is reported as back right after an Escape that was another dialog’s — one the dialog above answered with its own keys, or one whose close request it took', async ({ page }) => {
    await mount(page, [f('d'), f('e')]);
    await page.evaluate(() => {
      const reasons: string[] = ((window as any).reasons = []);
      for (const id of ['d', 'e']) {
        document.querySelector(`[data-fixture="${id}"] tanrei-dialog`)!.addEventListener('cancel', (e) => reasons.push(`${id}:${(e as CustomEvent<{ reason: string }>).detail.reason}`));
      }
    });
    const reasons = () => page.evaluate(() => (window as any).reasons as string[]);
    // The platform's back: a close request without a key, which reaches the native dialog as cancel.
    const back = (id: string) => dialog(page, id).evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })));
    const openAbove = async () => {
      await open(page, 'd');
      await host(page, 'e').evaluate((el: any) => (el.open = true));
      await expect.poll(() => isOpen(page, 'e')).toBe(true);
    };
    // Focus in the dialog above: its own keys answer Escape. The back that follows at once is the dialog below's.
    await openAbove();
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'e')).toBe(false);
    await back('d');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await reasons()).toEqual(['e:escape', 'd:back']);
    // Focus on no element: the Escape reaches the dialog above as its close request, and the back after it is still back.
    await openAbove();
    await page.evaluate(() => {
      let active = document.activeElement as HTMLElement | null;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement as HTMLElement;
      active?.blur();
    });
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('body');
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'e')).toBe(false);
    await back('d');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await reasons()).toEqual(['e:escape', 'd:back', 'e:escape', 'd:back']);
  });

  test('DLG-6: activating an action does not close the dialog', async ({ page }) => {
    await mount(page, [f('d')]);
    await open(page, 'd');
    await action(page, 'd', 'Discard').click();
    expect(await isOpen(page, 'd')).toBe(true);
    expect(await log(page)).toEqual(['d:Discard']);
  });

  test('DLG-13: centred, the container appears from where the appearance starts it — opacity 0 and scale 0.96 under the default system — grown about its centre over the enter motion; closing, it leaves the same way back over the exit motion on the accelerating curve, its last frame leaving no more than that curve does; nothing flickers, and focus moves at once', async ({ page }) => {
    await mount(page, [f('d')]);
    await page.locator('#open-d').focus();
    // Focus moves when it opens, while the motion runs: read in the step that opens it.
    let focusAtOnce: unknown = null;
    const opening = await sampleFrames(dialog(page, 'd'), async () => (focusAtOnce = await host(page, 'd').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
      const active = el.shadowRoot.activeElement;
      return active?.localName ?? null;
    })), { probe: appearProbe });
    expect(focusAtOnce).toBe('dialog');
    expectAppearStart(opening.frames[0]!, { opacity: 0, scale: 0.96 });
    expect(opening.rest.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1, tx: 0, ty: 0, blur: 0 });
    // About its centre.
    const box = await bounds(dialog(page, 'd'));
    const [ox, oy] = String(opening.frames[0]!.probe.origin).split(' ').map(Number.parseFloat);
    expect(ox).toBeCloseTo(box.width / 2, 1);
    expect(oy).toBeCloseTo(box.height / 2, 1);
    expectNoFlicker(opening);
    expectAnimated(opening, 'opacity');
    const drawn = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && !motion.on.includes('::') && ['opacity', 'scale'].includes(motion.name));
    for (const motion of drawn(opening)) {
      expect(motion.duration, motion.name).toBe(await resolveToken(page, T('motion-enter-duration'), 'duration'));
      expect(motion.easing, motion.name).toBe(await resolveEasing(page, T('motion-enter-easing')));
    }
    // (WebKit reports the scrim's fade as the container's own — its pseudo-element unnamed — so the properties are counted once each.)
    expect([...new Set(drawn(opening).map((motion) => motion.name))].sort()).toEqual(['opacity', 'scale']);
    // The modal role's tempo (MDL-7).
    expect(await resolveToken(page, T('motion-enter-duration'), 'duration')).toBe(await resolveToken(page, '--tanrei-sys-motion-role-appear-modal-enter', 'duration'));

    let afterClose: unknown = null;
    const closing = await sampleFrames(dialog(page, 'd'), async () => (afterClose = await host(page, 'd').evaluate(async (el: any) => {
      el.open = false;
      await el.updateComplete;
      const native = el.shadowRoot.querySelector('dialog') as HTMLDialogElement;
      return { open: native.open, focused: document.activeElement?.id ?? null };
    })), { probe: appearProbe });
    // No longer modal and focus back at once; drawn in the top layer until the exit has played, in every engine (MDL-7).
    expect(afterClose).toEqual({ open: false, focused: 'open-d' });
    expect(closing.rest.probe).toMatchObject({ opacity: 0, sx: 0.96, sy: 0.96 });
    expectNoFlicker(closing);
    expectAnimated(closing, 'opacity');
    const exit = await resolveEasing(page, T('motion-exit-easing'));
    // The exit role's curve (the accelerating one under the default system), as the scrim's fade is.
    expect(exit).toBe(await resolveEasing(page, '--tanrei-sys-motion-easing-exit'));
    for (const motion of drawn(closing)) {
      expect(motion.duration, motion.name).toBe(await resolveToken(page, T('motion-exit-duration'), 'duration'));
      expect(motion.easing, motion.name).toBe(exit);
    }
    expect([...new Set(drawn(closing).map((motion) => motion.name))].sort()).toEqual(['opacity', 'scale']);
    expectExitEnd(closing, { duration: await resolveToken(page, T('motion-exit-duration'), 'duration'), easing: bezierOf(exit) });
    expect(closing.frames.filter((frame) => frame.probe.opacity !== 0).length).toBeGreaterThan(3);
    expect(await css(dialog(page, 'd'), 'display')).toBe('none');
  });

  test('DLG-13: under the unfold appearance (m3-like) a centred container has no anchored edge: it grows on both axes from its centre', async ({ page }) => {
    await mount(page, [f('d')], WIDE, 'm3-like');
    expect(await token(page, '--tanrei-sys-behavior-appearance')).toBe('unfold');
    const opening = await sampleFrames(dialog(page, 'd'), () => host(page, 'd').evaluate((el: any) => (el.open = true)), { probe: appearProbe });
    expectAppearStart(opening.frames[0]!, { opacity: 0, scale: Number(await token(page, '--tanrei-sys-motion-appear-scale')) });
    expect(opening.rest.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1 });
    expectNoFlicker(opening);
  });

  test('DLG-13: where motion is reduced the container only fades, in and out, over sys.motion.role.reduced — no scale, no distance, no blur', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [f('d')]);
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    const own = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && !motion.on.includes('::') && !['display', 'overlay'].includes(motion.name)).map((motion) => [motion.name, motion.duration]);
    const opening = await sampleFrames(dialog(page, 'd'), () => host(page, 'd').evaluate((el: any) => (el.open = true)), { probe: appearProbe });
    expectAppearStart(opening.frames[0]!, { opacity: 0, scale: 1 });
    expect(opening.frames.every((frame) => frame.probe.sx === 1 && frame.probe.sy === 1 && frame.probe.ty === 0 && frame.probe.blur === 0)).toBe(true);
    // Only the opacity moves, over role.reduced (WebKit also lists the scrim's fade here, its pseudo-element unnamed).
    expect(own(opening)).toContainEqual(['opacity', reduced]);
    expect(own(opening).filter(([name]) => name !== 'opacity')).toEqual([]);
    const closing = await sampleFrames(dialog(page, 'd'), () => close(page, 'd'), { probe: appearProbe });
    expect(own(closing)).toContainEqual(['opacity', reduced]);
    expect(own(closing).filter(([name]) => name !== 'opacity')).toEqual([]);
    expect(closing.rest.probe).toMatchObject({ opacity: 0, sx: 1, sy: 1 });
  });

  for (const [form, size] of [['centred', WIDE], ['a sheet in a compact window', COMPACT]] as const) {
    test(`DLG-13, DLG-18, MOT-8: closing ${form}, the scrim is drawn at no opacity and takes no press from the first frame while the container still leaves by its own motion, and opening fades it in from no opacity, in every engine; where motion is reduced it is gone from the first frame too`, async ({ page }) => {
      await mount(page, [f('d')], size);
      await open(page, 'd');
      await motionEnded(page);
      const set = (value: boolean) => () => host(page, 'd').evaluate((el, v) => ((el as unknown as { open: boolean }).open = v), value);
      await expectScrimTakenAwayAtClose(page, page.locator('[data-fixture="d"]'), { open: set(true), close: set(false), what: `the dialog, ${form}` });
    });
  }

  test('DLG-13 (MDL-7, MOT-6, MOT-8): where motion is reduced the scrim fades in with the container, over sys.motion.role.reduced — not over the dialog’s own motion — and closing, only the container fades, the scrim gone at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [f('d')]);
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    expect(await resolveToken(page, T('motion-enter-duration'), 'duration')).not.toBe(reduced);
    expect(await resolveToken(page, T('motion-exit-duration'), 'duration')).not.toBe(reduced);
    // Every fade on the dialog: the container's and the scrim's (`::backdrop`; WebKit leaves its pseudo-element unnamed).
    const fades = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog') && motion.name === 'opacity').map((motion) => `${motion.on} ${motion.duration}`);
    const opening = fades(await sampleFrames(dialog(page, 'd'), () => host(page, 'd').evaluate((el: any) => (el.open = true)), { probe: appearProbe }));
    const closing = fades(await sampleFrames(dialog(page, 'd'), () => close(page, 'd'), { probe: appearProbe }));
    // MOT-8: closing, only the container fades; the scrim is gone at once.
    for (const [name, seen, count] of [['opening', opening, 2], ['closing', closing, 1]] as const) {
      expect(seen.length, `${name}: ${seen.join(', ')}`).toBe(count);
      expect(seen.every((fade) => fade.endsWith(` ${reduced}`)), `${name}: ${seen.join(', ')}`).toBe(true);
    }
  });

  test('DLG-13 (MOT-6): data-tanrei-motion="reduce" on the root, with no media query, reduces the container and its scrim exactly as prefers-reduced-motion does', async ({ page }) => {
    // Every motion on the dialog, its scrim (`::backdrop`) included, by where it runs, what it moves and for how long.
    const all = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog')).map((motion) => [motion.on, motion.name, motion.duration].join(' ')).sort();
    const run = async (by: 'the person' | 'the product') => {
      await mount(page, [f('d')], WIDE, undefined, { reducedMotion: by === 'the person', ...(by === 'the product' ? { motion: 'reduce' as const } : {}) });
      const opening = await sampleFrames(dialog(page, 'd'), () => host(page, 'd').evaluate((el: any) => (el.open = true)), { probe: appearProbe });
      const closing = await sampleFrames(dialog(page, 'd'), () => close(page, 'd'), { probe: appearProbe });
      return {
        start: opening.frames[0]!.probe,
        unmoved: [...opening.frames, ...closing.frames].every((frame) => frame.probe.sx === 1 && frame.probe.sy === 1 && frame.probe.ty === 0 && frame.probe.blur === 0),
        opening: all(opening),
        closing: all(closing),
        closed: closing.rest.probe,
      };
    };
    const person = await run('the person');
    const product = await run('the product');
    const reduced = await resolveToken(page, '--tanrei-sys-motion-role-reduced', 'duration');
    expect(person.unmoved).toBe(true);
    expect(person.opening.some((motion) => motion.endsWith(` opacity ${reduced}`))).toBe(true);
    expect(product).toEqual(person);
  });

  test('DLG-13: a motion turned round goes on from the opacity and the size it has reached — closed while it enters, and opened again while it leaves', async ({ page }) => {
    await mount(page, [f('d')]);
    await override(page, { [T('motion-enter-duration')]: '600ms', [T('motion-exit-duration')]: '600ms' });
    // A turn is read where the motion is held at half its length, not where a clock has let it get to; the new state is
    // set and read in the same task, before a frame has passed.
    const turn = (open: boolean) =>
      host(page, 'd').evaluate(async (el: any, to) => {
        const native = el.shadowRoot.querySelector('dialog') as HTMLElement;
        const read = () => {
          const style = getComputedStyle(native);
          return { opacity: Number(style.opacity), scale: style.scale === 'none' ? 1 : Number(style.scale.split(' ')[0]) };
        };
        const own = () => native.getAnimations().filter((a) => ['opacity', 'scale'].includes((a as CSSTransition).transitionProperty));
        // What the dialog carries, for the failure message: each animation's property, pseudo-element, state and keyframes
        // (a count alone does not say which motion is one too many).
        const listed = () =>
          native.getAnimations().map((a) => {
            const effect = a.effect as KeyframeEffect | null;
            const property = (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName ?? a.id;
            const values = effect?.getKeyframes().map((keyframe) => String(keyframe[property] ?? '')) ?? [];
            return `${property} ${JSON.stringify(effect?.pseudoElement ?? null)} ${a.playState} ${values.join(' → ')}`;
          });
        const running = own();
        for (const animation of running) {
          animation.pause();
          animation.currentTime = Number(animation.effect!.getComputedTiming().endTime) / 2;
        }
        const held = read();
        el.open = to;
        await el.updateComplete;
        const turned = own();
        for (const animation of turned) animation.pause();
        return { held, turned: read(), moving: turned.map((a) => (a as CSSTransition).transitionProperty).sort(), listed: listed().join('; ') };
      }, open);
    await host(page, 'd').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
    });
    const closedMidway = await turn(false);
    expect(closedMidway.held.opacity).toBeGreaterThan(0.05);
    expect(closedMidway.held.opacity).toBeLessThan(0.99);
    expect(closedMidway.moving, closedMidway.listed).toEqual(['opacity', 'scale']);
    expect(closedMidway.turned.opacity).toBeCloseTo(closedMidway.held.opacity, 2);
    expect(closedMidway.turned.scale).toBeCloseTo(closedMidway.held.scale, 3);
    await host(page, 'd').evaluate((el: any) => (el.shadowRoot.querySelector('dialog') as HTMLElement).getAnimations().forEach((a) => a.play()));
    // Opened again while it leaves: put back into the top layer where its exit has got to, not from its start.
    const openedMidway = await turn(true);
    expect(openedMidway.held.opacity).toBeGreaterThan(0.01);
    expect(openedMidway.moving, openedMidway.listed).toEqual(['opacity', 'scale']);
    expect(openedMidway.turned.opacity).toBeCloseTo(openedMidway.held.opacity, 2);
    expect(openedMidway.turned.scale).toBeCloseTo(openedMidway.held.scale, 3);
    expect(await isOpen(page, 'd')).toBe(true);
    await host(page, 'd').evaluate((el: any) => (el.shadowRoot.querySelector('dialog') as HTMLElement).getAnimations().forEach((a) => a.finish()));
    expect(await css(dialog(page, 'd'), 'opacity')).toBe('1');
  });

  test('DLG-13: a dialog in the page\'s markup with open appears in the first frame without its motion, and one mounted open after the first paint plays its entrance', async ({ page }) => {
    await mount(page, []);
    const main = page.locator('main');
    const mounted = await sampleFrames(main, () => main.evaluate((el) => el.insertAdjacentHTML('beforeend', '<tanrei-dialog id="late" headline="Discard draft?" open><tanrei-button slot="actions" confirming>Discard</tanrei-button></tanrei-dialog>')), { probe: appearProbe });
    expectAppearStart(mounted.frames[0]!, { opacity: 0, scale: 0.96 });
    expect(mounted.rest.probe).toMatchObject({ opacity: 1, sx: 1 });
    // In the page's markup, open before the first paint: there at once. The entrance would move the scale (0.96 under
    // the default system) and the opacity; the scrim does not fade in either.
    const atLoad = await loadOpen(page, spec, { icons: true, lead: '<tanrei-dialog headline="Discard draft?" open><tanrei-button slot="actions" confirming>Discard</tanrei-button></tanrei-dialog>' });
    const native = page.locator('tanrei-dialog').locator('dialog');
    expect(await native.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);
    expect(await native.evaluate((el) => [getComputedStyle(el).opacity, getComputedStyle(el).scale])).toEqual(['1', 'none']);
    expect(entrances(atLoad)).toEqual([]);
    expectDrawnFromFirstFrame(page);
  });

  test('DLG-13, DLG-10, MOT-3: a dialog in the page\'s markup with open whose actions are stacked (laid out again as it opens) starts no motion at all as the page loads — its scrim does not fade in either', async ({ page }) => {
    for (const id of ['stacked', 'compact-stacked']) {
      await page.setViewportSize(dialogWindow(id));
      const atLoad = await loadOpen(page, spec, { icons: true, fixtures: spec.fixtures.filter((f) => f.id === id) });
      expect(atLoad, `${id} in the page’s markup`).toEqual([]);
      expectDrawnFromFirstFrame(page, `${id} in the page’s markup`);
      const scrim = await dialog(page, id).evaluate((el) => getComputedStyle(el, '::backdrop').opacity);
      expect(scrim, `${id}: the scrim is drawn whole`).toBe('1');
    }
  });

  test('DLG-14: a dialog, or an alertdialog, named by the headline and described by the supporting text; an empty headline still opens and is reported', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [f('d'), f('alert', { alert: true, headline: 'Connection lost' }), f('nameless', { headline: '' })]);
    await open(page, 'd');
    await expect(page.getByRole('dialog', { name: 'Discard draft?' })).toHaveAttribute('aria-describedby', 'supporting');
    expect(await page.getByRole('dialog').evaluate((el) => (el.getRootNode() as ShadowRoot).getElementById('supporting')?.textContent)).toBe('The message you were writing will be deleted from this device.');
    await close(page, 'd');
    await open(page, 'alert');
    await expect(page.getByRole('alertdialog', { name: 'Connection lost' })).toHaveCount(1);
    await close(page, 'alert');
    await open(page, 'nameless');
    await expect.poll(() => seen.filter((w) => w.text.includes('DLG-14')).length).toBe(1);
  });

  test('DLG-15: a dialog opened from another stacks above it with its own scrim, the first inert; Escape dismisses only the top one, and focus returns inside the first', async ({ page }) => {
    await mount(page, [f('outer', {}, { content: '<button id="inner-opener">More</button>' })]);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<tanrei-dialog id="inner" headline="Are you sure?"><tanrei-button slot="actions" confirming>OK</tanrei-button></tanrei-dialog>');
      const inner: any = document.getElementById('inner');
      document.getElementById('inner-opener')!.addEventListener('click', () => (inner.open = true));
      inner.addEventListener('close', () => (window as any).log.push('inner:close'));
    });
    await open(page, 'outer');
    await page.locator('#inner-opener').focus();
    await page.keyboard.press('Enter');
    const innerDialog = page.locator('#inner').locator('dialog');
    await expect.poll(() => innerDialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);
    expect(await innerDialog.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await css(innerDialog, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    // The inner one is on top: the outer's controls are not what a point over them hits.
    const cancel = await bounds(action(page, 'outer', 'Cancel'));
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [cancel.x + 4, cancel.y + 4])).toBe('inner');
    await page.keyboard.press('Escape');
    await expect.poll(() => innerDialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(false);
    expect(await isOpen(page, 'outer')).toBe(true);
    await expect(page.locator('#inner-opener')).toBeFocused();
    expect(await log(page)).toEqual(['inner:close']);
  });

  test('DLG-15, DLG-2: two dialogs opened in the same task stack in the order they open — focus goes into the later one, Escape dismisses only it, and focus returns inside the first', async ({ page }) => {
    await mount(page, [closed('basic')]);
    await page.evaluate(() => {
      const pane = document.createElement('div');
      pane.innerHTML = ['first', 'second'].map((id) => `<tanrei-dialog id="${id}" headline="${id}"><tanrei-button slot="actions" confirming>OK ${id}</tanrei-button></tanrei-dialog>`).join('');
      document.body.append(pane);
    });
    await page.evaluate(async () => {
      const [first, second] = ['first', 'second'].map((id) => document.getElementById(id) as HTMLElement & { open: boolean; updateComplete: Promise<boolean> });
      first!.open = true;
      second!.open = true;
      await Promise.all([first!.updateComplete, second!.updateComplete]);
    });
    const within = (id: string) =>
      page.evaluate((host) => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        const dialog = document.getElementById(host)!;
        for (let at: Node | null = active; at; at = at instanceof ShadowRoot ? at.host : at.parentNode) if (at === dialog) return active!.localName;
        return null;
      }, id);
    const top = page.locator('#second').locator('dialog');
    expect(await top.evaluate((el) => el.matches(':modal'))).toBe(true);
    // DLG-2: no action is marked, so the dialog itself has focus.
    expect(await within('second')).toBe('dialog');
    await page.keyboard.press('Escape');
    await expect.poll(() => top.evaluate((el) => (el as HTMLDialogElement).open)).toBe(false);
    expect(await page.locator('#first').locator('dialog').evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);
    // DLG-15: back where the first dialog had given it as it opened (DLG-2).
    expect(await within('first')).toBe('dialog');
  });

  test('DLG-1, DLG-15: under another modal overlay — an image preview opened from it — the dialog is inert to a script too: focus() on what is slotted into it moves no focus, and it takes focus again once the overlay above has closed', async ({ page }) => {
    // WebKit keeps the lower dialog's style from when it was the topmost — "not inert" — so a script could focus into
    // it; `modalLayer` has it styled again.
    const preview = loadSpec('image-preview');
    await mountFixtures(page, preview, {
      fixtures: [{ ...preview.fixtures[0], id: 'above', props: { ...preview.fixtures[0].props, open: false } }],
      lead: '<tanrei-dialog id="under" headline="Room" open><button id="thumb" autofocus>Enlarge</button><tanrei-button slot="actions" confirming>Done</tanrei-button></tanrei-dialog>',
    });
    const above = page.locator('tanrei-image-preview');
    const thumb = page.locator('#thumb');
    await thumb.focus();
    await expect(thumb).toBeFocused();
    await above.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = true));
    await expect.poll(() => above.locator('dialog').evaluate((el) => el.matches(':modal'))).toBe(true);
    await expect(thumb).not.toBeFocused();
    // The engine has drawn the two: what it computed for the lower dialog is from now.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await thumb.evaluate((el) => ((el as HTMLElement).focus(), document.activeElement === el))).toBe(false);
    await above.evaluate((el) => ((el as HTMLElement & { open: boolean }).open = false));
    await expect.poll(() => above.locator('dialog').evaluate((el) => (el as HTMLDialogElement).open)).toBe(false);
    expect(await thumb.evaluate((el) => ((el as HTMLElement).focus(), document.activeElement === el))).toBe(true);
  });

  test('DLG-19: with no action it still opens and lays out its parts, and a debug build reports it as an error; all actions disabled with closedby none is reported too', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [
      f('none', {}, { items: [] }),
      f('trapped', { dismissible: false }, { items: [act('Cancel', { dismissive: true, disabled: true }), act('Discard', { confirming: true, disabled: true })] }),
      f('fine', { dismissible: false }),
    ]);
    await open(page, 'none');
    await expect(dialog(page, 'none').locator('.headline')).toBeVisible();
    await expect(dialog(page, 'none').locator('.supporting')).toBeVisible();
    await expect(dialog(page, 'none').locator('.actions')).toBeHidden();
    await expect.poll(() => seen.filter((r) => r.type === 'error' && r.text.includes('DLG-19') && r.text.includes('no action')).length).toBe(1);
    await close(page, 'none');
    // Counted each time it opens.
    await open(page, 'none');
    await expect.poll(() => seen.filter((r) => r.type === 'error' && r.text.includes('DLG-19') && r.text.includes('no action')).length).toBe(2);
    await close(page, 'none');
    await open(page, 'trapped');
    await expect.poll(() => seen.filter((r) => r.type === 'error' && r.text.includes('DLG-19') && r.text.includes('disabled')).length).toBe(1);
    await close(page, 'trapped');
    await open(page, 'fine');
    expect(seen.filter((r) => r.text.includes('DLG-19')).length).toBe(3);
  });

  // The first mount defines the element; every later document is read with the definition there, so the dialog opens at
  // its start tag. An engine that runs the element's first update before it has read the dialog's children (WebKit;
  // SSH-16 was the side sheet's) would count no action and find no mark. A test per fixture written open — two mounts a
  // page, the first to define the element — not one page that mounts them all.
  const writtenOpen = spec.fixtures.filter((fx) => fx.props.open === true);
  test('DLG-2, DLG-19: the spec has fixtures written open', () => {
    expect(writtenOpen.length).toBeGreaterThan(0);
  });
  for (const fixture of writtenOpen) {
    test(`DLG-2, DLG-19: a dialog written open in a document that is read after the element was defined counts the actions it was written with: ${fixture.id}`, async ({ page }) => {
      const seen = reports(page);
      await mount(page, [f('first')]);
      await mount(page, [fixture], dialogWindow(fixture.id));
      await expect.poll(() => isOpen(page, fixture.id)).toBe(true);
      await expect(host(page, fixture.id).locator('.actions')).toBeVisible();
      // Counted with its actions, so not reported as trapped.
      expect(seen.filter((r) => r.text.includes('DLG-19'))).toEqual([]);
    });
  }

  test('DLG-2, DLG-19: a dialog written open in a document that is read after the element was defined is reported while trapped by its markup and not once it has a way out, and gives focus to the element marked in it', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [f('first')]);
    // A dialog trapped by its markup is still reported, and one with a way out is not.
    await mount(page, [f('fine', { open: true, dismissible: false })]);
    await expect.poll(() => isOpen(page, 'fine')).toBe(true);
    await page.waitForTimeout(100);
    expect(seen.filter((r) => r.text.includes('DLG-19'))).toEqual([]);
    await mount(page, [f('none', { open: true }, { items: [] })]);
    await expect.poll(() => seen.filter((r) => r.type === 'error' && r.text.includes('DLG-19') && r.text.includes('no action')).length).toBe(1);
    await page.waitForTimeout(100);
    expect(seen.filter((r) => r.text.includes('DLG-19')).length).toBe(1);
    // DLG-2: the mark stands after the dialog's start tag too.
    await mount(page, [f('marked', { open: true }, { content: '<input id="name" aria-label="Name" autofocus />' })]);
    await expect.poll(() => isOpen(page, 'marked')).toBe(true);
    await expect.poll(() => focused(page)).toBe('name');
  });
});

test.describe('layout', () => {
  test('DLG-7: in a window that is not compact, centred, at least the margin from every edge, as wide as its widest part within its bounds; its color, elevation and corners, eased (cupertino)', async ({ page }) => {
    await mount(page, [closed('basic'), closed('scrolling'), f('long-actions', {}, { items: [act('Keep editing the draft', { dismissive: true }), act('Discard the draft', { confirming: true })] })]);
    const [margin, minW, maxW, pad, gap] = await Promise.all(['container-margin', 'container-min-width', 'container-max-width', 'container-padding', 'actions-gap'].map((n) => resolveToken(page, T(n))));
    await open(page, 'basic');
    const d = dialog(page, 'basic');
    let b = await bounds(d);
    expect(b.width).toBeGreaterThanOrEqual(minW - 0.5);
    expect(b.width).toBeLessThanOrEqual(maxW + 0.5);
    expect(b.x + b.width / 2).toBeCloseTo(WIDE.width / 2, 0);
    expect(b.y + b.height / 2).toBeCloseTo(WIDE.height / 2, 0);
    expect(await css(d, 'background-color')).toBe(await resolveColor(page, T('container-color')));
    expect(await css(d, 'box-shadow')).toBe(await resolveShadow(page, T('container-elevation')));
    expect(Number.parseFloat(await css(d, 'border-top-left-radius'))).toBe(await resolveToken(page, T('container-shape')));
    await close(page, 'basic');
    // Its widest part may be the actions in one row at their own widths.
    await open(page, 'long-actions');
    const row = await Promise.all(['Keep editing the draft', 'Discard the draft'].map((label) => action(page, 'long-actions', label).evaluate((el) => (el.shadowRoot!.querySelector('.label') as HTMLElement).scrollWidth)));
    b = await bounds(dialog(page, 'long-actions'));
    expect(b.width + 0.5).toBeGreaterThanOrEqual(Math.min(maxW, row.reduce((a, w) => a + w, 0) + gap + 2 * pad));
    await close(page, 'long-actions');
    await open(page, 'scrolling');
    b = await bounds(dialog(page, 'scrolling'));
    expect(b.width).toBeCloseTo(Math.min(maxW, WIDE.width - 2 * margin), 0);
    expect(b.y).toBeCloseTo(margin, 0);
    expect(b.y + b.height).toBeCloseTo(WIDE.height - margin, 0);
    // Wide window: the widest is max-width.
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect.poll(async () => (await bounds(dialog(page, 'scrolling'))).width).toBeCloseTo(maxW, 0);
    // Cupertino eases the corners.
    await page.setViewportSize(WIDE);
    await mountFixtures(page, spec, { icons: true, system: 'cupertino', fixtures: [spec.fixtures[0]] });
    const c = dialog(page, 'basic');
    await expect.poll(() => c.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);
    const radius = await resolveToken(page, T('container-shape'));
    if (await page.evaluate(() => CSS.supports('corner-shape: superellipse(log(2, 2))'))) {
      expect(Number.parseFloat((await css(c, 'corner-top-left-shape')).replace(/^superellipse\(|\)$/g, ''))).toBeCloseTo(Math.log2(2.6), 3);
      expect(Number.parseFloat(await css(c, 'border-top-left-radius'))).toBeCloseTo(radius * 1.24, 2);
    } else expect(Number.parseFloat(await css(c, 'border-top-left-radius'))).toBe(radius);
  });

  test('DLG-8: the padding, the parts container.gap apart with the empty ones left out, the actions below; the headline wraps; the headline and supporting text in their roles and colors; the content color and body text', async ({ page }) => {
    await mount(page, [
      f('d', {}, { content: 'Anyone on the team with the link can open this document.' }),
      f('bare', { supportingText: '' }),
      f('wraps', { headline: 'A headline long enough that it cannot stay on one line in the widest dialog there is' }),
    ]);
    await open(page, 'd');
    const [pad, gap, above] = await Promise.all(['container-padding', 'container-gap', 'actions-margin-block-start'].map((n) => resolveToken(page, T(n))));
    const box = await bounds(dialog(page, 'd'));
    const parts = dialog(page, 'd');
    const [headline, supporting, content, actions] = await Promise.all(['.headline', '.supporting', '.content', '.actions'].map((s) => bounds(parts.locator(s))));
    expect(headline.x - box.x).toBeCloseTo(pad, 0);
    expect(headline.y - box.y).toBeCloseTo(pad, 0);
    expect(supporting.y - (headline.y + headline.height)).toBeCloseTo(gap, 0);
    expect(content.y - (supporting.y + supporting.height)).toBeCloseTo(gap, 0);
    expect(actions.y - (content.y + content.height)).toBeCloseTo(above, 0);
    expect(box.y + box.height - (actions.y + actions.height)).toBeCloseTo(pad, 0);
    expect(await css(parts.locator('.headline'), 'color')).toBe(await resolveColor(page, T('headline-color')));
    expect(await css(parts.locator('.headline'), 'font-size')).toBe(`${await resolveToken(page, T('headline-typescale-font-size'))}px`);
    expect(await css(parts.locator('.supporting'), 'color')).toBe(await resolveColor(page, T('supporting-text-color')));
    expect(await css(parts.locator('.supporting'), 'font-size')).toBe(`${await resolveToken(page, T('supporting-text-typescale-font-size'))}px`);
    expect(await css(parts.locator('.content'), 'color')).toBe(await resolveColor(page, T('content-color')));
    expect(await css(parts.locator('.content'), 'font-size')).toBe(`${await resolveToken(page, '--tanrei-sys-typescale-body-font-size')}px`);
    await close(page, 'd');
    // A headline and its actions: no middle, the actions actions.margin-block-start below the headline.
    await open(page, 'bare');
    const only = await bounds(dialog(page, 'bare').locator('.headline'));
    const bareActions = await bounds(dialog(page, 'bare').locator('.actions'));
    expect(bareActions.y - (only.y + only.height)).toBeCloseTo(above, 0);
    for (const part of ['.middle', '.icon']) await expect(dialog(page, 'bare').locator(part)).toBeHidden();
    await close(page, 'bare');
    // Wrapping, never truncated.
    await open(page, 'wraps');
    const long = dialog(page, 'wraps').locator('.headline');
    const lineHeight = Number.parseFloat(await css(long, 'line-height'));
    expect((await bounds(long)).height).toBeGreaterThan(lineHeight * 1.5);
    expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5)).toBe(true);
  });

  test('DLG-9: inline, the icon at its size and color, unselected, header.gap before the headline and centred on its first line, everything aligned to the start; above (a system choice), icon and headline centred; without an icon, the start', async ({ page }) => {
    const iconItems = [act('Cancel', { dismissive: true }), act('Delete', { confirming: true })];
    await mount(page, [
      f('i', {}, { slots: { icon: 'delete' }, items: iconItems }),
      f('wrapping', { headline: 'A headline long enough that it wraps onto a second line beside its icon' }, { slots: { icon: 'delete' }, items: iconItems }),
      f('plain'),
    ]);
    await open(page, 'i');
    const d = dialog(page, 'i');
    const icon = d.locator('.icon');
    expect(await css(icon, 'font-size')).toBe(`${await resolveToken(page, T('icon-size'))}px`);
    expect(await css(icon, 'color')).toBe(await resolveColor(page, T('icon-color')));
    expect((await css(icon, '--tanrei-icon-fill')).trim()).toBe(await token(page, '--tanrei-sys-icon-fill-unselected'));
    const [box, ib, hb] = [await bounds(d), await bounds(icon), await bounds(d.locator('.headline'))];
    const [pad, headerGap] = await Promise.all(['container-padding', 'header-gap'].map((n) => resolveToken(page, T(n))));
    expect(ib.x - box.x).toBeCloseTo(pad, 0);
    expect(hb.x - (ib.x + ib.width)).toBeCloseTo(headerGap, 0);
    const line = Number.parseFloat(await css(d.locator('.headline'), 'line-height'));
    expect(ib.y + ib.height / 2).toBeCloseTo(hb.y + line / 2, 0);
    // DLG-23: the layout's start edge is written physically, because the text's own direction does not decide it.
    expect(await css(d.locator('.headline'), 'text-align')).toBe('left');
    expect(await css(d.locator('.supporting'), 'text-align')).toBe('left');
    await close(page, 'i');
    // A headline that wraps keeps the icon beside its first line.
    await open(page, 'wrapping');
    const w = dialog(page, 'wrapping');
    const [wi, wh] = [await bounds(w.locator('.icon')), await bounds(w.locator('.headline'))];
    expect(wh.height).toBeGreaterThan(line * 1.5);
    expect(wi.y + wi.height / 2).toBeCloseTo(wh.y + line / 2, 0);
    await close(page, 'wrapping');
    // Above, as a system chooses it: the icon above the headline, container.gap apart, both centred; the text at the start.
    await override(page, { [T('icon-placement')]: 'above' });
    await open(page, 'i');
    const [ab, ai, ah] = [await bounds(d), await bounds(icon), await bounds(d.locator('.headline'))];
    const gap = await resolveToken(page, T('container-gap'));
    expect(ai.x + ai.width / 2).toBeCloseTo(ab.x + ab.width / 2, 0);
    expect(ah.y - (ai.y + ai.height)).toBeCloseTo(gap, 0);
    expect(await css(d.locator('.headline'), 'text-align')).toBe('center');
    expect(await css(d.locator('.supporting'), 'text-align')).toBe('left');
    await close(page, 'i');
    // Without an icon the headline is at the start, whatever the placement.
    await open(page, 'plain');
    expect(await css(dialog(page, 'plain').locator('.headline'), 'text-align')).toBe('left');
  });

  test('DLG-10: fill — dismissive at the start and confirming at the end of a row the actions share equally, actions.gap apart; a column as wide as the container, confirming on top, when a label does not fit its share; focus follows the placed order', async ({ page }) => {
    await mount(page, [closed('basic'), closed('stacked'), f('given', {}, { items: [act('Discard', { confirming: true }), act('Cancel', { dismissive: true })] })]);
    const [gap, pad] = await Promise.all(['actions-gap', 'container-padding'].map((n) => resolveToken(page, T(n))));
    await open(page, 'basic');
    const box = await bounds(dialog(page, 'basic'));
    const [cancel, discard] = [await bounds(action(page, 'basic', 'Cancel')), await bounds(action(page, 'basic', 'Discard'))];
    expect(cancel.x - box.x).toBeCloseTo(pad, 0);
    expect(discard.x - (cancel.x + cancel.width)).toBeCloseTo(gap, 0);
    expect(box.x + box.width - (discard.x + discard.width)).toBeCloseTo(pad, 0);
    expect(cancel.width).toBeCloseTo(discard.width, 0);
    expect(cancel.y).toBeCloseTo(discard.y, 0);
    // The Button's container fills its share, its label centred.
    const container = await bounds(action(page, 'basic', 'Cancel').locator('button'));
    expect(container.width).toBeCloseTo(cancel.width, 0);
    await close(page, 'basic');
    // Given confirming first: still placed dismissive first, in focus order too (BGR-15).
    await open(page, 'given');
    const [gc, gd] = [await bounds(action(page, 'given', 'Cancel')), await bounds(action(page, 'given', 'Discard'))];
    expect(gc.x).toBeLessThan(gd.x);
    expect(await tabOrder(page, 'given', 2)).toEqual(['Cancel', 'Discard']);
    await close(page, 'given');
    // Stacked: confirming on top, then the unflagged one, dismissive at the bottom — each as wide as the inner width.
    await open(page, 'stacked');
    await expect(dialog(page, 'stacked').locator('.actions')).toHaveClass(/stacked/);
    const labels = ['Allow while using the app', 'Allow once', "Don't allow"];
    const rows = await Promise.all(labels.map((label) => bounds(action(page, 'stacked', label))));
    const sb = await bounds(dialog(page, 'stacked'));
    for (let i = 1; i < rows.length; i++) expect(rows[i].y - (rows[i - 1].y + rows[i - 1].height)).toBeCloseTo(gap, 0);
    for (const r of rows) {
      expect(r.x - sb.x).toBeCloseTo(pad, 0);
      expect(r.width).toBeCloseTo(sb.width - 2 * pad, 0);
    }
    expect(await tabOrder(page, 'stacked', 3)).toEqual(labels);
    // Re-decided when the width changes: a wide window gives the row room again.
    await page.setViewportSize({ width: 1200, height: 800 });
    await override(page, { [T('container-max-width')]: '1000px' });
    await expect(dialog(page, 'stacked').locator('.actions')).not.toHaveClass(/stacked/);
    const wide = await Promise.all(labels.map((label) => bounds(action(page, 'stacked', label))));
    expect(wide[2].x).toBeLessThan(wide[1].x);
    expect(wide[1].x).toBeLessThan(wide[0].x);
  });

  test('DLG-10: re-decided while a motion scales the container (WebKit plays the entrance again when a token is written on the root), the row or the column, and the width the container is sized to, are those it then rests at in every frame', async ({ page }) => {
    await mount(page, [closed('stacked')]);
    await open(page, 'stacked');
    await expect(dialog(page, 'stacked').locator('.actions')).toHaveClass(/stacked/);
    await page.setViewportSize({ width: 1200, height: 800 });
    // Read in each frame as drawn: the arrangement, and the row the container is sized to (`--_row`).
    const placed = (root: Element) => ({ stacked: !!root.querySelector('.actions')?.classList.contains('stacked'), row: Number.parseFloat((root as HTMLElement).style.getPropertyValue('--_row')) });
    const widened = await sampleFrames(dialog(page, 'stacked'), () => override(page, { [T('container-max-width')]: '1000px' }), { probe: placed });
    const rest = widened.rest.probe as { stacked: boolean; row: number };
    expect(rest.stacked, 'a wide window gives the row room again').toBe(false);
    for (const frame of widened.frames) {
      const seen = frame.probe as { stacked: boolean; row: number };
      expect(seen.stacked, `frame ${frame.index} is placed as it rests`).toBe(false);
      expect(seen.row, `frame ${frame.index} is sized as it rests`).toBeCloseTo(rest.row, 0);
    }
  });

  test('DLG-10: end (a system choice) — at their own widths, the row at the end; a column as wide as its widest action, at the end, when the row does not fit', async ({ page }) => {
    await mount(page, [closed('basic'), closed('stacked')]);
    await override(page, { [T('actions-arrangement')]: 'end' });
    const [gap, pad] = await Promise.all(['actions-gap', 'container-padding'].map((n) => resolveToken(page, T(n))));
    await open(page, 'basic');
    const box = await bounds(dialog(page, 'basic'));
    const [cancel, discard] = [await bounds(action(page, 'basic', 'Cancel')), await bounds(action(page, 'basic', 'Discard'))];
    expect(box.x + box.width - (discard.x + discard.width)).toBeCloseTo(pad, 0);
    expect(discard.x - (cancel.x + cancel.width)).toBeCloseTo(gap, 0);
    expect(cancel.x - box.x).toBeGreaterThan(pad + 1);
    await close(page, 'basic');
    // Narrow enough that the row does not fit.
    await override(page, { [T('container-max-width')]: '320px' });
    await open(page, 'stacked');
    await expect(dialog(page, 'stacked').locator('.actions')).toHaveClass(/stacked/);
    const sb = await bounds(dialog(page, 'stacked'));
    const rows = await Promise.all(['Allow while using the app', 'Allow once', "Don't allow"].map((label) => bounds(action(page, 'stacked', label))));
    const widest = Math.max(...rows.map((r) => r.width));
    for (const r of rows) {
      expect(r.width).toBeCloseTo(widest, 0);
      expect(sb.x + sb.width - (r.x + r.width)).toBeCloseTo(pad, 0);
    }
    expect(rows[0].y).toBeLessThan(rows[1].y);
    expect(rows[1].y).toBeLessThan(rows[2].y);
  });

  test('DLG-11: the keyboard focus of the scrolling part is drawn inside its edges and stays there while it scrolls — its inner stroke does not move away with the content', async ({ page }) => {
    await mount(page, [closed('scrolling')]);
    await open(page, 'scrolling');
    const scroll = dialog(page, 'scrolling').locator('.scroll');
    await tabTo(page, scroll);
    expect(await scroll.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    expect(await innerStrokeAtEdges(page, scroll), 'before it is scrolled').toEqual({ top: true, bottom: true });
    await scroll.evaluate((el) => (el.scrollTop = 40));
    expect(await scroll.evaluate((el) => el.scrollTop)).toBe(40);
    expect(await innerStrokeAtEdges(page, scroll), 'scrolled by 40').toEqual({ top: true, bottom: true });
    await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(await innerStrokeAtEdges(page, scroll), 'scrolled to its end').toEqual({ top: true, bottom: true });
  });

  test('DLG-11: where the focus style is glow, the keyboard focus of the scrolling part is the same two focus colors as a halo inside its edges, and no line — in a browser without style queries too', async ({ page }) => {
    await mount(page, [closed('scrolling')]);
    await rootTokens(page, { '--tanrei-sys-behavior-focus-style': 'glow' });
    await open(page, 'scrolling');
    const scroll = dialog(page, 'scrolling').locator('.scroll');
    await tabTo(page, scroll);
    const ring = dialog(page, 'scrolling').locator('.scroll ~ .focus');
    expect(await css(ring, 'outline-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await css(ring, 'box-shadow', '::after')).toContain(await resolveColor(page, '--tanrei-sys-color-focus-ring'));
  });

  test('DLG-11: long content scrolls between the fixed header and actions; under always both dividers stand for as long as it scrolls, at its top included; none while everything fits', async ({ page }) => {
    await mount(page, [closed('scrolling'), closed('basic')]);
    await open(page, 'scrolling');
    const d = dialog(page, 'scrolling');
    const scroll = d.locator('.scroll');
    const divider = (which: '::before' | '::after') => css(d.locator('.middle'), 'visibility', which);
    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    // At rest, nothing scrolled: the header and the actions are ruled off from the part that scrolls.
    expect([await divider('::before'), await divider('::after')]).toEqual(['visible', 'visible']);
    await scroll.evaluate((el) => (el.scrollTop = 100));
    await expect.poll(() => divider('::before')).toBe('visible');
    expect(await divider('::after')).toBe('visible');
    await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
    expect([await divider('::before'), await divider('::after')]).toEqual(['visible', 'visible']);
    await close(page, 'scrolling');
    await open(page, 'basic');
    expect(await css(dialog(page, 'basic').locator('.middle'), 'visibility', '::before')).toBe('hidden');
    expect(await css(dialog(page, 'basic').locator('.middle'), 'visibility', '::after')).toBe('hidden');
  });

  test('DLG-11: under scroll, a divider below the header once scrolled and above the actions while more lies below; none while everything fits', async ({ page }) => {
    const scrolling = closed('scrolling');
    await mount(page, [{ ...scrolling, props: { ...scrolling.props, dividerVisibility: 'scroll' } }, { ...closed('basic'), props: { ...closed('basic').props, dividerVisibility: 'scroll' } }]);
    await open(page, 'scrolling');
    const d = dialog(page, 'scrolling');
    const scroll = d.locator('.scroll');
    const middle = d.locator('.middle');
    const divider = (which: '::before' | '::after') => css(middle, 'visibility', which);
    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    expect(await divider('::before')).toBe('hidden');
    expect(await divider('::after')).toBe('visible');
    // It scrolls from the keyboard too: the scrolling part is a Tab stop, with its ring drawn inside.
    await expect(scroll).toHaveAttribute('tabindex', '0');
    const headline = await bounds(d.locator('.headline'));
    const actions = await bounds(d.locator('.actions'));
    await scroll.evaluate((el) => (el.scrollTop = 100));
    await expect.poll(() => divider('::before')).toBe('visible');
    expect(await bounds(d.locator('.headline'))).toEqual(headline);
    expect(await bounds(d.locator('.actions'))).toEqual(actions);
    await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect.poll(() => divider('::after')).toBe('hidden');
    // The divider: its width and color, across the container.
    const line = await middle.evaluate((el) => {
      const s = getComputedStyle(el, '::before');
      return { height: Number.parseFloat(s.height), color: s.backgroundColor, left: Number.parseFloat(s.left), right: Number.parseFloat(s.right) };
    });
    const pad = await resolveToken(page, T('container-padding'));
    expect(line).toEqual({ height: await resolveToken(page, T('divider-width')), color: await resolveColor(page, T('divider-color')), left: -pad, right: -pad });
    await close(page, 'scrolling');
    await open(page, 'basic');
    await expect(dialog(page, 'basic').locator('.scroll')).not.toHaveAttribute('tabindex');
    expect(await css(dialog(page, 'basic').locator('.middle'), 'visibility', '::before')).toBe('hidden');
    expect(await css(dialog(page, 'basic').locator('.middle'), 'visibility', '::after')).toBe('hidden');
  });

  test('DLG-11: the scrolling part is ::part(scroll) and reaches the container’s edges whatever inline padding ::part(container) is given, never overflowing it; its dividers and focus box follow; a sticky foot’s scroll padding is written on it', async ({ page }) => {
    await mount(page, [closed('scrolling')]);
    await page.addStyleTag({ content: 'tanrei-dialog::part(container) { padding-inline: 8px 40px; } tanrei-dialog::part(scroll) { scroll-padding-block-end: 56px; }' });
    await open(page, 'scrolling');
    const d = dialog(page, 'scrolling');
    const scroll = d.locator('.scroll');
    await expect(scroll).toHaveAttribute('part', 'scroll');
    expect(await css(scroll, 'scroll-padding-block-end')).toBe('56px');
    expect(await scroll.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    /** Where the scrolling part, the dividers and the focus box stand against the container, at its start and its end. */
    const geometry = () =>
      d.evaluate((el) => {
        const rtl = getComputedStyle(el).direction === 'rtl';
        const outer = el.getBoundingClientRect();
        const edges = (box: { left: number; right: number }) => {
          const left = Math.round(box.left - outer.left);
          const right = Math.round(outer.right - box.right);
          return rtl ? [right, left] : [left, right];
        };
        const middle = el.querySelector('.middle')!;
        const m = middle.getBoundingClientRect();
        const pseudo = (which: string) => {
          const style = getComputedStyle(middle, which);
          return edges({ left: m.left + Number.parseFloat(style.left), right: m.right - Number.parseFloat(style.right) });
        };
        const s = el.querySelector('.scroll')!;
        const style = getComputedStyle(s);
        const inset = (rtl ? [style.paddingRight, style.paddingLeft] : [style.paddingLeft, style.paddingRight]).map((v) => Math.round(Number.parseFloat(v)));
        return {
          overflow: el.scrollWidth - el.clientWidth,
          scroll: edges(s.getBoundingClientRect()),
          inset,
          before: pseudo('::before'),
          after: pseudo('::after'),
          focus: edges(el.querySelector('.focus')!.getBoundingClientRect()),
        };
      });
    const at = (start: number, end: number) => ({ overflow: 0, scroll: [0, 0], inset: [start, end], before: [0, 0], after: [0, 0], focus: [0, 0] });
    expect(await geometry()).toEqual(at(8, 40));
    // A change of padding while it is open is followed, and in right-to-left the start is the right.
    await page.addStyleTag({ content: 'tanrei-dialog::part(container) { padding-inline: 48px 0px; }' });
    await expect.poll(geometry).toEqual(at(48, 0));
    await host(page, 'scrolling').evaluate((el) => el.setAttribute('dir', 'rtl'));
    await expect.poll(geometry).toEqual(at(48, 0));
    expect(await d.evaluate((el) => getComputedStyle(el).paddingRight)).toBe('48px');
  });

  test('DLG-24: auto follows comp.dialog.divider.visibility, which follows sys.behavior.divider-visibility; the attribute overrides it; a change is drawn at once; an unknown value is auto and reported', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [closed('scrolling')]);
    await open(page, 'scrolling');
    const d = dialog(page, 'scrolling');
    const before = () => css(d.locator('.middle'), 'visibility', '::before');
    const after = () => css(d.locator('.middle'), 'visibility', '::after');
    // The default system's choice is always.
    expect(await token(page, T('divider-visibility'))).toBe('always');
    expect(await before()).toBe('visible');
    // The system's choice set to scroll: the content is at its top, so the divider below the header goes, at once.
    await override(page, { '--tanrei-sys-behavior-divider-visibility': 'scroll' });
    await expect.poll(before).toBe('hidden');
    expect(await after()).toBe('visible');
    // The component token set apart from the system's choice.
    await override(page, { [T('divider-visibility')]: 'always' });
    await expect.poll(before).toBe('visible');
    // The attribute overrides the token.
    await host(page, 'scrolling').evaluate(async (el: any) => {
      el.dividerVisibility = 'scroll';
      await el.updateComplete;
    });
    await expect(host(page, 'scrolling')).toHaveAttribute('divider-visibility', 'scroll');
    await expect.poll(before).toBe('hidden');
    // The scroll position is kept across a change.
    await d.locator('.scroll').evaluate((el) => (el.scrollTop = 60));
    await expect.poll(before).toBe('visible');
    await host(page, 'scrolling').evaluate(async (el: any) => {
      el.dividerVisibility = 'always';
      await el.updateComplete;
    });
    expect(await d.locator('.scroll').evaluate((el) => el.scrollTop)).toBe(60);
    // A value the dialog does not define is drawn as auto (the token's always here) and reported.
    await host(page, 'scrolling').evaluate(async (el: any) => {
      el.setAttribute('divider-visibility', 'sometimes');
      await el.updateComplete;
    });
    await d.locator('.scroll').evaluate((el) => (el.scrollTop = 0));
    await expect.poll(before).toBe('visible');
    await expect.poll(() => seen.some((m) => m.text.includes('DLG-24') && m.text.includes('sometimes'))).toBe(true);
  });

  test('DLG-12: with no room left for the scrolled part (large text, a short window) all the parts scroll together, and nothing is cut off', async ({ page }) => {
    await mount(page, [f('d', { headline: 'A long headline that takes several lines when the text is large' })]);
    await page.setViewportSize({ width: WIDE.width, height: 220 });
    await override(page, { '--tanrei-dial-type-base': '24px' });
    await open(page, 'd');
    const d = dialog(page, 'd');
    await expect(d).toHaveClass(/whole/);
    expect(await css(d, 'overflow-y')).toBe('auto');
    expect(await d.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    // Everything can be reached by scrolling the dialog.
    await d.evaluate((el) => (el.scrollTop = el.scrollHeight));
    const [actions, box] = [await bounds(d.locator('.actions')), await bounds(d)];
    expect(actions.y + actions.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
    // Room again: back to the scrolled middle.
    await page.setViewportSize(WIDE);
    await override(page, { '--tanrei-dial-type-base': '' });
    await expect(d).not.toHaveClass(/whole/);
  });

  test('DLG-16: right-to-left puts the icon at the right of the headline, the text at the right, dismissive at the right and confirming at the left of a row, a column unchanged', async ({ page }) => {
    await mount(page, [f('d', {}, { slots: { icon: 'delete' } }), closed('stacked')]);
    for (const id of ['d', 'stacked']) await page.locator(`[data-fixture="${id}"]`).evaluate((el) => el.setAttribute('dir', 'rtl'));
    await open(page, 'd');
    const d = dialog(page, 'd');
    const [box, icon, headline, cancel, discard] = await Promise.all([bounds(d), bounds(d.locator('.icon')), bounds(d.locator('.headline')), bounds(action(page, 'd', 'Cancel')), bounds(action(page, 'd', 'Discard'))]);
    const pad = await resolveToken(page, T('container-padding'));
    expect(box.x + box.width - (icon.x + icon.width)).toBeCloseTo(pad, 0);
    expect(headline.x + headline.width).toBeLessThanOrEqual(icon.x + 0.5);
    expect(await css(d.locator('.supporting'), 'direction')).toBe('rtl');
    expect(box.x + box.width - (cancel.x + cancel.width)).toBeCloseTo(pad, 0);
    expect(discard.x - box.x).toBeCloseTo(pad, 0);
    // Reading order is still dismissive first.
    expect(await tabOrder(page, 'd', 2)).toEqual(['Cancel', 'Discard']);
    await close(page, 'd');
    await open(page, 'stacked');
    const rows = await Promise.all(['Allow while using the app', 'Allow once', "Don't allow"].map((label) => bounds(action(page, 'stacked', label))));
    expect(rows[0].y).toBeLessThan(rows[1].y);
    expect(rows[1].y).toBeLessThan(rows[2].y);
  });

  test('DLG-21: the direction is the nearest ancestor’s — not the root’s and not a setting of the dialog’s own; when it changes while the dialog is shown it is drawn for the new direction at once, without a motion, keeping its open state and its focus', async ({ page }) => {
    // The verify: the direction set on an ancestor inside the page (the fixture's stage), not on the root.
    await mount(page, [f('d', {}, { slots: { icon: 'delete' }, direction: 'rtl' })]);
    expect(await page.evaluate(() => document.documentElement.getAttribute('dir'))).toBeNull();
    expect(await host(page, 'd').evaluate((el) => [el.getAttribute('dir'), el.matches(':dir(rtl)'), Object.keys((el.constructor as unknown as { properties: object }).properties).some((p) => /^dir|direction/i.test(p))])).toEqual([null, true, false]);
    await open(page, 'd');
    const d = dialog(page, 'd');
    const pad = await resolveToken(page, T('container-padding'));
    /** The icon's, the dismissive action's and the confirming action's distance from the container's left and right edges. */
    const placed = async () => {
      const box = await bounds(d);
      const from = async (locator: Locator) => {
        const b = await bounds(locator);
        return { left: b.x - box.x, right: box.x + box.width - (b.x + b.width) };
      };
      return { icon: await from(d.locator('.icon')), cancel: await from(action(page, 'd', 'Cancel')), discard: await from(action(page, 'd', 'Discard')) };
    };
    const rtl = await placed();
    expect(rtl.icon.right, 'right-to-left: the icon at the right').toBeCloseTo(pad, 0);
    expect(rtl.cancel.right, 'right-to-left: dismissive at the right').toBeCloseTo(pad, 0);
    expect(rtl.discard.left, 'right-to-left: confirming at the left').toBeCloseTo(pad, 0);
    // Shown, with keyboard focus on an action.
    await tabTo(page, action(page, 'd', 'Discard'));
    expect(await focused(page)).toBe('Discard');
    await motionEnded(host(page, 'd'));
    // Changed on the ancestor after the first render: no transition starts and nothing moves.
    await watchTransitions(host(page, 'd'));
    await page.locator('[data-fixture="d"]').evaluate(async (el) => {
      el.setAttribute('dir', 'ltr');
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    expect(await transitionsRun(host(page, 'd')), 'no transition').toEqual([]);
    expect(await host(page, 'd').evaluate((el, every) => ((0, eval)(every) as (root: Element) => Animation[])(el).map((a) => (a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName), EVERY_ANIMATION), 'nothing moves').toEqual([]);
    const ltr = await placed();
    expect(ltr.icon.left, 'left-to-right: the icon at the left').toBeCloseTo(pad, 0);
    expect(ltr.cancel.left, 'left-to-right: dismissive at the left').toBeCloseTo(pad, 0);
    expect(ltr.discard.right, 'left-to-right: confirming at the right').toBeCloseTo(pad, 0);
    // Its open state and its focus are kept; the reading order is still dismissive first.
    expect(await isOpen(page, 'd')).toBe(true);
    expect(await focused(page)).toBe('Discard');
    expect(await log(page)).toEqual([]);
    // Where no ancestor sets one, the document's.
    await page.locator('[data-fixture="d"]').evaluate((el) => el.removeAttribute('dir'));
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    expect((await placed()).icon.right).toBeCloseTo(pad, 0);
  });

  test('DLG-22: in right-to-left the icon helper mirrors a glyph of the icon slot that the icon set marks, or the product forces, inside its own box, and not one the product forbids or an unmarked one; the dialog mirrors nothing itself, never a picture, and nothing in left-to-right', async ({ page }) => {
    const MIRRORED = 'matrix(-1, 0, 0, 1, 0, 0)';
    const icon = (name: string, attributes = '') => `<span slot="icon"${attributes ? ` ${attributes}` : ''}>${name}</span>`;
    // The verify: arrow_forward is marked by the default icon set and check is not.
    await mount(page, [
      f('marked', {}, { content: icon('arrow_forward'), direction: 'rtl' }),
      f('unmarked', {}, { content: icon('check'), direction: 'rtl' }),
      f('forbidden', {}, { content: icon('arrow_forward', 'data-mirror="never"'), direction: 'rtl' }),
      f('forced', {}, { content: icon('check', 'data-mirror="always"'), direction: 'rtl' }),
      f('ltr', {}, { content: icon('arrow_forward') }),
      f('picture', {}, { content: '<svg slot="icon" viewBox="0 0 20 20"><path d="M2 10h14"/></svg>', direction: 'rtl' }),
    ]);
    const glyph = (id: string) => host(page, id).locator('> [slot="icon"]');
    const transform = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).transform);
    // Marked by the name, whatever the direction; drawn mirrored only in right-to-left.
    await expect(glyph('marked')).toHaveAttribute('data-tanrei-mirrored', '');
    await expect(glyph('ltr')).toHaveAttribute('data-tanrei-mirrored', '');
    expect(await glyph('unmarked').getAttribute('data-tanrei-mirrored')).toBeNull();
    expect(await glyph('picture').getAttribute('data-tanrei-mirrored')).toBeNull();
    // Drawn while the dialog is shown, each in turn.
    const shown = async (id: string) => {
      await open(page, id);
      const seen = await transform(glyph(id));
      await close(page, id);
      await expect.poll(() => isOpen(page, id)).toBe(false);
      return seen;
    };
    const drawn: Record<string, string> = {};
    for (const id of ['unmarked', 'forbidden', 'forced', 'ltr', 'picture']) drawn[id] = await shown(id);
    expect(drawn).toEqual({ unmarked: 'none', forbidden: 'none', forced: MIRRORED, ltr: 'none', picture: 'none' });
    // Inside its own box, about its vertical centre line: the box's place and size, the glyph's color and fill, and
    // DLG-16's order (the icon at the right of the headline) are those of the unmirrored one.
    const measure = async (id: string) => {
      await open(page, id);
      const d = dialog(page, id);
      const [box, part, headline, slotted] = [await bounds(d), await bounds(d.locator('.icon')), await bounds(d.locator('.headline')), glyph(id)];
      const seen = {
        transform: await transform(slotted),
        place: [Math.round((part.x - box.x) * 100) / 100, Math.round((part.y - box.y) * 100) / 100, part.width, part.height],
        afterHeadline: part.x >= headline.x + headline.width - 0.5,
        paint: await slotted.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).fontVariationSettings, getComputedStyle(el).fontSize]),
        origin: await slotted.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const [x, y] = getComputedStyle(el).transformOrigin.split(' ').map(Number.parseFloat);
          return [Math.abs(x - r.width / 2) < 0.01, Math.abs(y - r.height / 2) < 0.01];
        }),
        own: await d.evaluate((el) => [el, ...el.querySelectorAll('*')].every((p) => getComputedStyle(p).transform === 'none')),
      };
      await close(page, id);
      await expect.poll(() => isOpen(page, id)).toBe(false);
      return seen;
    };
    const [mirrored, plain] = [await measure('marked'), await measure('unmarked')];
    expect([mirrored.transform, plain.transform]).toEqual([MIRRORED, 'none']);
    expect({ ...mirrored, transform: '', origin: [] }).toEqual({ ...plain, transform: '', origin: [] });
    expect(mirrored.afterHeadline).toBe(true);
    expect(mirrored.origin).toEqual([true, true]);
    // The dialog transforms no part of its own: the mirroring is the icon helper's, on the slotted glyph.
    expect(mirrored.own).toBe(true);
    // The direction changes while it is shown: the mark stays, the drawing follows.
    await open(page, 'marked');
    await page.locator('[data-fixture="marked"]').evaluate((el) => el.setAttribute('dir', 'ltr'));
    expect(await transform(glyph('marked'))).toBe('none');
    await expect(glyph('marked')).toHaveAttribute('data-tanrei-mirrored', '');
  });
});

test.describe('compact window', () => {
  const B = (name: string) => `--tanrei-comp-bottom-sheet-${name}`;
  /** DLG-17: the dialog as a frame draws it — its box (to half a pixel), its color, its fade, scale and slide, and its scrim's fade. */
  const placedProbe: Probe = (root) => {
    const d = root.shadowRoot!.querySelector('dialog')!;
    const style = getComputedStyle(d);
    const box = d.getBoundingClientRect();
    const half = (n: number) => Math.round(n * 2) / 2;
    return { x: half(box.x), y: half(box.y), w: half(box.width), h: half(box.height), color: style.backgroundColor, opacity: Number(style.opacity), scale: style.scale, translate: style.translate, scrim: Number(getComputedStyle(d, '::backdrop').opacity) };
  };
  /**
   * DLG-17, crossing the width while open, in every engine: no motion of the dialog or its scrim is held, no frame draws
   * it faded, scaled or slid, and from the first frame drawn after the crossing it stands where it rests.
   */
  const expectCrossedAtOnce = (seen: Frames, what: string) => {
    expect(seen.motions.filter((motion) => motion.on.startsWith('dialog')), `${what}: no motion of the dialog`).toEqual([]);
    for (const frame of [...seen.frames, seen.rest]) {
      const { opacity, scale, translate, scrim } = frame.probe;
      expect({ opacity, scale, translate, scrim }, `${what}, frame ${frame.index}: drawn whole over its whole scrim`).toEqual({ opacity: 1, scale: 'none', translate: 'none', scrim: 1 });
      // (Motion time stands still while the test acts, and runs from the first frame after it.)
      if (frame.time > 0) expect(frame.probe, `${what}, frame ${frame.index}: where it rests`).toEqual(seen.rest.probe);
    }
  };
  test('DLG-17: narrower than compact.window-width it takes the bottom sheet’s appearance — at the bottom edge, as wide as the window up to its greatest width, its color, elevation and top corners, square at the bottom — and stays a modal dialog; crossing the width moves it at once, focus kept; own and 0 keep it centred; an unknown value is a sheet, and reported', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [closed('compact'), f('own', { compactPresentation: 'own' })], COMPACT);
    const windowWidth = await resolveToken(page, T('compact-window-width'));
    expect(COMPACT.width).toBeLessThan(windowWidth);
    expect(WIDE.width).toBeGreaterThanOrEqual(windowWidth);
    await open(page, 'compact');
    const d = dialog(page, 'compact');
    const [maxW, radius, padding] = await Promise.all([resolveToken(page, B('container-max-width')), resolveToken(page, B('container-shape')), resolveToken(page, T('container-padding'))]);
    let b = await bounds(d);
    expect(b.x).toBeCloseTo(0, 0);
    expect(b.width).toBeCloseTo(Math.min(maxW, COMPACT.width), 0);
    expect(b.y + b.height).toBeCloseTo(COMPACT.height, 0);
    for (const corner of ['top-left', 'top-right']) expect(Number.parseFloat(await css(d, `border-${corner}-radius`))).toBeCloseTo(radius, 1);
    for (const corner of ['bottom-left', 'bottom-right']) expect(Number.parseFloat(await css(d, `border-${corner}-radius`))).toBe(0);
    expect(await css(d, 'background-color')).toBe(await resolveColor(page, B('container-color')));
    expect(await css(d, 'box-shadow')).toBe(await resolveShadow(page, B('container-elevation')));
    // Its parts keep the dialog's padding and its scrim is the dialog's own.
    expect(Number.parseFloat(await css(d, 'padding-inline-start'))).toBeCloseTo(padding, 1);
    expect(await css(d, 'background-color', '::backdrop')).toBe(await resolveColor(page, T('scrim-color')));
    // Still a modal dialog, dismissed as one, with no handle.
    expect(await d.evaluate((el) => el.matches(':modal'))).toBe(true);
    await expect(page.getByRole('dialog', { name: 'Discard draft?' })).toHaveCount(1);
    await expect(host(page, 'compact').locator('.handle')).toHaveCount(0);
    // Crossing the width while open: centred at once, focus where it was.
    await tab(page);
    expect(await focused(page)).toBe('Cancel');
    // At once, read in what each frame paints and in the dialog's own motions, the same in every engine (Firefox and
    // WebKit send no `transitionrun` for a transition that ends in the task that began it).
    const centred = await sampleFrames(
      host(page, 'compact'),
      async () => {
        await page.setViewportSize(WIDE);
        await expect.poll(async () => {
          const box = await bounds(d);
          return Math.round(box.y + box.height / 2);
        }).toBe(WIDE.height / 2);
      },
      { probe: placedProbe, elements: false },
    );
    expectCrossedAtOnce(centred, 'centred');
    expect(await d.evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await focused(page)).toBe('Cancel');
    await watchTransitions(d);
    const docked = await sampleFrames(
      host(page, 'compact'),
      async () => {
        await page.setViewportSize(COMPACT);
        await expect.poll(async () => Math.round((await bounds(d)).y + (await bounds(d)).height)).toBe(COMPACT.height);
      },
      { probe: placedProbe, elements: false },
    );
    expectCrossedAtOnce(docked, 'at the bottom edge');
    expect(await transitionsRun(d)).toEqual([]);
    expect(await focused(page)).toBe('Cancel');
    // Escape still dismisses it.
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'compact')).toBe(false);
    // own: centred in the compact window, the dialog's own color and corners.
    await open(page, 'own');
    const o = dialog(page, 'own');
    b = await bounds(o);
    expect(b.y + b.height / 2).toBeCloseTo(COMPACT.height / 2, 0);
    expect(await css(o, 'background-color')).toBe(await resolveColor(page, T('container-color')));
    // …and a change of compact-presentation while open is drawn at once.
    await host(page, 'own').evaluate((el: any) => (el.compactPresentation = 'sheet'));
    await expect.poll(async () => Math.round((await bounds(o)).y + (await bounds(o)).height)).toBe(COMPACT.height);
    await close(page, 'own');
    // An unknown value: a sheet, and reported.
    await host(page, 'own').evaluate((el: any) => (el.compactPresentation = 'centred'));
    await open(page, 'own');
    expect(Math.round((await bounds(o)).y + (await bounds(o)).height)).toBe(COMPACT.height);
    expect(seen.some((r) => r.text.includes('DLG-17') && r.text.includes('"centred"'))).toBe(true);
    await close(page, 'own');
    // 0: no window is compact — centred in the same window.
    await override(page, { [T('compact-window-width')]: '0px' });
    await open(page, 'compact');
    b = await bounds(d);
    expect(b.y + b.height / 2).toBeCloseTo(COMPACT.height / 2, 0);
  });

  test('DLG-18: as a sheet it slides up from below the bottom edge over the bottom sheet’s enter motion, without growing, and down over its exit motion, the scrim fading; only fades where motion is reduced', async ({ page }) => {
    await mount(page, [closed('compact')], COMPACT);
    // The motions at 40 s, each ended by hand: what is read 'on its way' is read some answers after the change that
    // begins it. The durations are read from the transitions after the override, so the binding to the tokens is
    // still what is proved.
    await override(page, { [B('motion-enter-duration')]: '40s', [B('motion-exit-duration')]: '40s' });
    await page.locator('#open-compact').focus();
    await host(page, 'compact').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
    });
    expect(await focused(page)).toBe('dialog');
    const d = dialog(page, 'compact');
    const running = await d.evaluate((el) => el.getAnimations().map((a) => ({ property: (a as CSSTransition).transitionProperty, duration: a.effect!.getTiming().duration })));
    expect(running).toEqual(expect.arrayContaining([{ property: 'translate', duration: 40_000 }]));
    expect(running.map((r) => r.property)).not.toContain('scale');
    expect(running.map((r) => r.property)).not.toContain('opacity');
    const [moving, height] = await d.evaluate((el) => [Number.parseFloat(getComputedStyle(el).translate.split(' ')[1] ?? '0'), el.getBoundingClientRect().height]);
    expect(moving).toBeGreaterThan(0);
    expect(moving).toBeLessThanOrEqual(height + 0.5);
    await d.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    // (Closed and read in one step: nothing of the test stands between the close and what moves at it.)
    const leaving = await host(page, 'compact').evaluate(async (el: any) => {
      el.open = false;
      await el.updateComplete;
      return (el.shadowRoot.querySelector('dialog') as HTMLElement).getAnimations().map((a) => ({ property: (a as CSSTransition).transitionProperty, duration: a.effect!.getTiming().duration }));
    });
    // A closed dialog stays drawn in the top layer for its exit, in every engine (MDL-7).
    expect(leaving).toEqual(expect.arrayContaining([{ property: 'translate', duration: 40_000 }]));
    expect(leaving.map((l) => l.property)).not.toContain('scale');
    expect(await css(d, 'display')).not.toBe('none');
    const out = await d.evaluate((el) => {
      const style = getComputedStyle(el);
      return { properties: style.transitionProperty.split(', '), duration: Number.parseFloat(style.transitionDuration) * 1000, scale: style.scale };
    });
    expect(out.properties).toContain('translate');
    expect(out.duration).toBe(40_000);
    expect(out.scale).toBe('none');
    await d.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    // Out of view: its own height below its place, and not across (no inline offset: `0px` or `0%`, as the engine writes it).
    expect(await css(d, 'translate')).toMatch(/^0(px|%)? 100%$/);
    await expect(page.locator('#open-compact')).toBeFocused();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(page, [closed('compact')], COMPACT);
    // (Opened and read in one step: the fade is as long as the system says, and no answer may stand in it.)
    const reduced = await host(page, 'compact').evaluate(async (el: any) => {
      el.open = true;
      await el.updateComplete;
      return (el.shadowRoot.querySelector('dialog') as HTMLElement).getAnimations().map((a) => (a as CSSTransition).transitionProperty);
    });
    expect(reduced).toContain('opacity');
    expect(reduced).not.toContain('translate');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('DLG-18: as a sheet it moves as a modal bottom sheet does — its first frame held its own height below the bottom edge, whole and unscaled; up over the bottom sheet’s enter motion and down the same way over its exit motion on the accelerating curve, the scrim in step over the same duration; nothing flickers, the exit’s last frame leaves no more than its curve does, and the exit is drawn in every engine; under the unfold appearance (m3-like) too', async ({ page }) => {
    const d = dialog(page, 'compact');
    const opened = (open: boolean) => () => host(page, 'compact').evaluate(async (el: any, o) => {
      el.open = o;
      await el.updateComplete;
    }, open);
    await mount(page, [closed('compact')], COMPACT);
    const frozen = await freezeFirstFrame(d, opened(true), { probe: sheetProbe });
    expect(slidOut(frozen.frame, 'bottom')).toBeCloseTo(1, 2);
    expect(frozen.frame.probe).toMatchObject({ opacity: 1, sx: 1, sy: 1, scrim: 0 });
    await frozen.release();
    // The sheet's own opacity never moves, so an `opacity` is the scrim's (which WebKit reports as the dialog's own).
    const own = (seen: Frames) => seen.motions.filter((motion) => motion.on.startsWith('dialog'));
    for (const system of [undefined, 'm3-like']) {
      await mount(page, [closed('compact')], COMPACT, system);
      // m3-like keeps its dialog centred in every window (a compact window width of 0): given one, it is a sheet there.
      if (system) await override(page, { [T('compact-window-width')]: `${COMPACT.width + 1}px` });
      const [enter, exit] = [await resolveToken(page, B('motion-enter-duration'), 'duration'), await resolveToken(page, B('motion-exit-duration'), 'duration')];
      const [enterEasing, exitEasing] = [await resolveEasing(page, B('motion-enter-easing')), await resolveEasing(page, B('motion-exit-easing'))];
      const opening = await sampleFrames(d, opened(true), { probe: sheetProbe });
      expect(slidOut(opening.frames[0]!, 'bottom'), system).toBeCloseTo(1, 2);
      expect(slidOut(opening.rest, 'bottom'), system).toBeCloseTo(0, 2);
      expectSlidOnly(opening, 'bottom');
      expectNoFlicker(opening);
      expect([...new Set(own(opening).map((motion) => motion.name))].sort(), system).toEqual(['opacity', 'translate']);
      for (const motion of own(opening)) expect([motion.name, motion.duration, motion.easing], system).toEqual([motion.name, enter, enterEasing]);
      const closing = await sampleFrames(d, opened(false), { probe: sheetProbe });
      expectSlidOnly(closing, 'bottom');
      expectNoFlicker(closing);
      for (const motion of own(closing)) expect([motion.name, motion.duration, motion.easing], system).toEqual([motion.name, exit, exitEasing]);
      expectSlideExitEnd(closing, 'bottom', { duration: exit, easing: bezierOf(exitEasing) });
    }
  });
});

test.describe('actions', () => {
  test('DLG-20: an action without a variant takes actions.variant (tonal in the default system) from its tokens and states; one with a variant keeps it; the flags never change a look', async ({ page }) => {
    await mount(page, [closed('basic'), closed('action-variants')]);
    const paint = (locator: Locator) => locator.locator('button').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await token(page, T('actions-variant'))).toBe('tonal');
    await open(page, 'basic');
    const tonal = await resolveColor(page, '--tanrei-comp-button-tonal-container-color');
    for (const label of ['Cancel', 'Discard']) {
      await expect(action(page, 'basic', label)).not.toHaveAttribute('variant');
      expect(await paint(action(page, 'basic', label))).toBe(tonal);
    }
    // Its states are the variant's: hovered paints the tonal hovered container.
    await action(page, 'basic', 'Discard').hover();
    await expect.poll(() => paint(action(page, 'basic', 'Discard'))).toBe(await resolveColor(page, '--tanrei-comp-button-tonal-hovered-container-color'));
    await close(page, 'basic');
    // Set: kept as set (the pointer moved off, so no action is hovered).
    await page.mouse.move(0, 0);
    await open(page, 'action-variants');
    expect(await paint(action(page, 'action-variants', 'Cancel'))).toBe(await resolveColor(page, '--tanrei-comp-button-text-container-color'));
    expect(await paint(action(page, 'action-variants', 'Delete'))).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
    await close(page, 'action-variants');
    // A system's choice: outlined for every action without one.
    await override(page, { [T('actions-variant')]: 'outlined' });
    await open(page, 'basic');
    expect(await paint(action(page, 'basic', 'Cancel'))).toBe(await resolveColor(page, '--tanrei-comp-button-outlined-container-color'));
    // A variant written later wins; removed, the dialog's again.
    await action(page, 'basic', 'Cancel').evaluate((el) => el.setAttribute('variant', 'filled'));
    await expect.poll(() => paint(action(page, 'basic', 'Cancel'))).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
    await action(page, 'basic', 'Cancel').evaluate((el) => el.removeAttribute('variant'));
    await expect.poll(() => paint(action(page, 'basic', 'Cancel'))).toBe(await resolveColor(page, '--tanrei-comp-button-outlined-container-color'));
    // Taken out of the dialog, a Button is Button's default again.
    await action(page, 'basic', 'Cancel').evaluate((el) => document.body.append(el));
    await expect.poll(() => page.locator('body > tanrei-button').locator('button').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
    // An unknown name is the first value (filled). The dialog opens again during its exit, so its actions are still drawn
    // and Discard's colors move from outlined to filled over the Button's state transition: polled, like a variant written
    // later above.
    await close(page, 'basic');
    await override(page, { [T('actions-variant')]: 'sparkly' });
    await open(page, 'basic');
    await expect(action(page, 'basic', 'Discard').locator('button')).toHaveAttribute('data-host-variant', 'filled');
    await expect.poll(() => paint(action(page, 'basic', 'Discard'))).toBe(await resolveColor(page, '--tanrei-comp-button-filled-container-color'));
  });

  for (const written of ['open', 'closed'] as const) {
    test(`DLG-20: the actions written inside a dialog (${written}) draw its variant from their own first render — never the Button's own default first — and start no transition`, async ({ page }) => {
      await mount(page, [closed('basic')]);
      const drawn = await page.evaluate(
        async ({ open, every }) => {
          const pane = document.createElement('div');
          document.body.append(pane);
          pane.innerHTML = `<tanrei-dialog headline="Discard draft?"${open ? ' open' : ''}><tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Discard</tanrei-button></tanrei-dialog>`;
          // The actions are upgraded with the dialog, and their shadow roots are there, empty, before any of them has
          // rendered: what each draws is seen from its first render on.
          const actions = [...pane.querySelectorAll('tanrei-button')];
          const records: MutationRecord[] = [];
          const observer = new MutationObserver((list) => records.push(...list));
          for (const action of actions) observer.observe(action.shadowRoot!, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-host-variant'] });
          await new Promise((frame) => requestAnimationFrame(frame));
          await new Promise((frame) => requestAnimationFrame(frame));
          records.push(...observer.takeRecords());
          observer.disconnect();
          const buttons = actions.map((action) => action.shadowRoot!.querySelector<HTMLElement>('button')!);
          const result = {
            variants: buttons.map((button) => button.dataset.hostVariant),
            drawn: buttons.every((button) => records.some((record) => [...record.addedNodes].some((node) => node === button || node.contains(button)))),
            changed: records.filter((record) => record.type === 'attributes').length,
            transitions: buttons.flatMap((button) => ((0, eval)(every) as (root: Element) => Animation[])(button)).length,
          };
          pane.remove();
          return result;
        },
        { open: written === 'open', every: EVERY_ANIMATION },
      );
      expect(drawn).toEqual({ variants: ['tonal', 'tonal'], drawn: true, changed: 0, transitions: 0 });
    });
  }

  test('DLG-20, DLG-2, DLG-14, BTN-40: a destructive confirmation — an alertdialog whose Cancel takes the dialog’s variant and initial focus where the product marks it, and whose Delete keeps its filled variant and its destructive, at the end of the row', async ({ page }) => {
    const id = 'destructive-confirmation';
    await mount(page, [closed(id)]);
    // DLG-2: the product marks the least destructive action with the platform's own mark (the guidance in the spec's notes).
    await action(page, id, 'Cancel').evaluate((el) => el.setAttribute('autofocus', ''));
    await open(page, id);
    expect(await focused(page)).toBe('Cancel');
    await expect(page.getByRole('alertdialog', { name: 'Delete 3 files?' })).toHaveCount(1);
    const look = (label: string) =>
      action(page, id, label)
        .locator('button')
        .evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }));
    const B = (name: string) => resolveColor(page, `--tanrei-comp-button-${name}`);
    // Cancel is the dialog's variant, not destructive; Delete is filled and destructive, as set.
    await page.mouse.move(0, 0);
    await expect.poll(() => look('Delete')).toEqual({ background: await B('filled-destructive-container-color'), color: await B('filled-destructive-label-color') });
    await expect(action(page, id, 'Cancel').locator('button')).toHaveAttribute('data-host-variant', 'tonal');
    await expect(action(page, id, 'Cancel')).not.toHaveAttribute('destructive');
    // The flags place them: the dismissive action at the start of the row, the confirming one at its end.
    const [cancel, del] = [await bounds(action(page, id, 'Cancel')), await bounds(action(page, id, 'Delete'))];
    expect(cancel.x).toBeLessThan(del.x);
  });

  test('DLG-10: an action marked both confirming and dismissive is placed among the unflagged ones and reported (BGR-18)', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [f('both', {}, { items: [act('Discard', { confirming: true }), act('Both', { confirming: true, dismissive: true }), act('Cancel', { dismissive: true })] })]);
    await open(page, 'both');
    expect(await tabOrder(page, 'both', 3)).toEqual(['Cancel', 'Both', 'Discard']);
    await expect.poll(() => seen.filter((r) => r.text.includes('BGR-18')).length).toBe(1);
  });
});

test.describe('header, reason and width', () => {
  /** Every `cancel`'s reason, as `<id>:<reason>`. */
  const reasons = (page: P) =>
    page.evaluate(() => {
      const seen: string[] = ((window as any).reasons = []);
      for (const d of document.querySelectorAll<any>('tanrei-dialog')) {
        const id = d.closest('[data-fixture]')?.dataset.fixture ?? d.id;
        d.addEventListener('cancel', (e: CustomEvent) => seen.push(`${id}:${e.detail?.reason}`));
      }
    });
  const reasonLog = (page: P) => page.evaluate(() => (window as any).reasons as string[]);
  /** Every Tanrei Button the dialog draws in its own shadow root (the actions are the product's, in the light DOM). */
  const ownButtons = (page: P, id: string) => host(page, id).evaluate((el) => el.shadowRoot!.querySelectorAll('tanrei-button').length);

  test('DLG-5: dismiss carries its reason — escape, back and scrim', async ({ page }) => {
    await mount(page, [f('d')]);
    await reasons(page);
    // The platform's back first: a close request without a key, before any Escape has been pressed.
    await open(page, 'd');
    await dialog(page, 'd').evaluate((el) => el.dispatchEvent(new Event('cancel', { cancelable: true })));
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await open(page, 'd');
    await page.keyboard.press('Escape');
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    await open(page, 'd');
    await page.mouse.click(4, 4);
    await expect.poll(() => isOpen(page, 'd')).toBe(false);
    expect(await reasonLog(page)).toEqual(['d:back', 'd:escape', 'd:scrim']);
    expect(await log(page)).toEqual(['d:cancel', 'd:close', 'd:cancel', 'd:close', 'd:cancel', 'd:close']);
  });

  test('DLG-26: the header is one row of the icon and the headline across the inner width, nothing at its end; with neither, no header', async ({ page }) => {
    await mount(page, [f('d'), f('i', {}, { slots: { icon: 'delete' } }), f('untitled', { headline: '' })]);
    const pad = await resolveToken(page, T('container-padding'));
    for (const id of ['d', 'i']) {
      await open(page, id);
      const d = dialog(page, id);
      const header = d.locator('[part="header"]');
      await expect(header).toBeVisible();
      // The row holds the icon and the headline, and nothing after them.
      expect(await header.evaluate((el) => [...el.children].map((child) => [...child.classList].sort().join(' ')))).toEqual([id === 'i' ? 'head with-icon' : 'head']);
      const [box, hb] = [await bounds(d), await bounds(d.locator('.headline'))];
      expect(box.x + box.width - (hb.x + hb.width)).toBeCloseTo(pad, 0);
      await close(page, id);
    }
    // No headline and no icon: no header, and the supporting text starts at the padding.
    await open(page, 'untitled');
    const u = dialog(page, 'untitled');
    await expect(u.locator('[part="header"]')).toBeHidden();
    expect((await bounds(u.locator('.supporting'))).y - (await bounds(u)).y).toBeCloseTo(pad, 0);
  });

  test('DLG-28: a dialog draws no close button — closable and close-label, as attributes or as properties, draw nothing and are reported; focus and Tab reach the actions', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [f('asked'), f('written'), f('plain')]);
    await host(page, 'asked').evaluate((el) => {
      el.setAttribute('closable', '');
      el.setAttribute('close-label', 'Close');
    });
    await host(page, 'written').evaluate((el: any) => {
      el.closable = true;
      el.closeLabel = 'Close';
    });
    for (const id of ['asked', 'written', 'plain']) {
      await open(page, id);
      // Nothing of the dialog's own: no Button, nothing named Close; focus starts on the dialog, and Tab reaches the
      // first action.
      expect(await ownButtons(page, id)).toBe(0);
      await expect(host(page, id).getByRole('button', { name: 'Close' })).toHaveCount(0);
      expect(await focused(page)).toBe('dialog');
      expect(await tabOrder(page, id, 1)).toEqual(['Cancel']);
      await close(page, id);
    }
    const said = (needle: string) => seen.filter((r) => r.text.includes('DLG-28') && r.text.includes(needle));
    await expect.poll(() => said('<tanrei-dialog>').length).toBe(2);
    expect(said('a dialog has no close button').length).toBe(2);
  });

  test('DLG-27: small, medium and large are their widths whatever the parts ask, never wider than the window less the margins; content is DLG-7’s; a compact window places every width alike; a change is drawn at once; an unknown width is content and reported', async ({ page }) => {
    const seen = reports(page);
    await mount(page, [f('d', { width: 'small' }), f('content')]);
    const [margin, minW, maxW, small, medium, large] = await Promise.all(
      ['container-margin', 'container-min-width', 'container-max-width', 'width-small', 'width-medium', 'width-large'].map((n) => resolveToken(page, T(n))),
    );
    await open(page, 'd');
    const d = dialog(page, 'd');
    expect((await bounds(d)).width).toBeCloseTo(small, 0);
    await expect(host(page, 'd')).toHaveAttribute('width', 'small');
    await host(page, 'd').evaluate((el: any) => (el.width = 'medium'));
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(Math.min(medium, WIDE.width - 2 * margin), 0);
    // Large is wider than this window allows: the window less the margins.
    await host(page, 'd').evaluate((el: any) => (el.width = 'large'));
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(Math.min(large, WIDE.width - 2 * margin), 0);
    // In a wide window it is its width, wider than max-width.
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(large, 0);
    expect(large).toBeGreaterThan(maxW);
    // Focus is kept through a change.
    await dialog(page, 'd').evaluate((el) => (el as HTMLElement).focus());
    await host(page, 'd').evaluate((el: any) => (el.width = 'small'));
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(small, 0);
    expect(await focused(page)).toBe('dialog');
    // A compact window: a sheet as wide as the window, whatever width names (DLG-17).
    const sheetWidth = Math.min(await resolveToken(page, '--tanrei-comp-bottom-sheet-container-max-width'), COMPACT.width);
    await page.setViewportSize(COMPACT);
    await host(page, 'd').evaluate((el: any) => (el.width = 'large'));
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(sheetWidth, 0);
    await host(page, 'd').evaluate((el: any) => (el.width = 'small'));
    await expect.poll(async () => (await bounds(d)).width).toBeCloseTo(sheetWidth, 0);
    await close(page, 'd');
    // Content (the default) is sized by its parts, between min-width and max-width.
    await page.setViewportSize(WIDE);
    await open(page, 'content');
    const c = await bounds(dialog(page, 'content'));
    expect(c.width).toBeGreaterThanOrEqual(minW - 0.5);
    expect(c.width).toBeLessThanOrEqual(maxW + 0.5);
    await close(page, 'content');
    // Unknown: drawn as content, and reported.
    await host(page, 'content').evaluate((el: any) => (el.width = 'huge'));
    await open(page, 'content');
    expect((await bounds(dialog(page, 'content'))).width).toBeCloseTo(c.width, 0);
    expect(seen.some((r) => r.text.includes('DLG-27') && r.text.includes('"huge"'))).toBe(true);
  });
});

test.describe('Lit development mode', () => {
  // Lit's development build warns (`change-in-update`) when an element sets one of its reactive properties inside its
  // own update — in `firstUpdated` or `updated` — so that one update schedules another. A product's development server
  // resolves Lit's `development` export, so a product sees the warning; the harness's bundle is Lit's production build,
  // which does not check. This page defines the components from a development build of the package instead.
  const dist = (file: string) => fileURLToPath(new URL(`../../../dist/${file}`, import.meta.url));
  let development: string | undefined;
  const developmentBundle = () =>
    (development ??= buildSync({
      entryPoints: [dist('all.js')],
      bundle: true,
      write: false,
      format: 'esm',
      conditions: ['development'],
      define: { 'process.env.NODE_ENV': '"development"' },
    }).outputFiles[0].text.replaceAll('</script', '<\\/script'));

  test('mounting, opening, changing and closing it never schedules an update from inside an update (Lit’s change-in-update)', async ({ page }) => {
    await page.setViewportSize(WIDE);
    // `basic` is written open; the others are opened, changed and closed one by one.
    const fixtures = [spec.fixtures.find((fx) => fx.id === 'basic')!, f('words'), closed('icon'), closed('content'), closed('scrolling')];
    const production = fs.readFileSync(dist('tanrei.bundle.js'), 'utf8');
    // Before the bundle: every change-in-update warning is kept with the step it came in, and Lit is made to warn again
    // the next time (it warns once a page for each message, and the message names only the tag).
    const lead = `<script>
      window.step = 'mount';
      window.seen = [];
      const warn = console.warn;
      console.warn = (...args) => {
        if (String(args[0]).includes('change-in-update')) {
          window.seen.push(window.step);
          // Lit records the message after it is written.
          queueMicrotask(() => globalThis.litIssuedWarnings?.clear());
        }
        warn(...args);
      };
    </script>`;
    const markup = await fixturesDocument(spec, { icons: true, fixtures, lead });
    expect(markup.includes(production), 'the document embeds the production bundle this test replaces').toBe(true);
    await page.setContent(markup.replace(production, developmentBundle));
    await page.waitForFunction(() => !!customElements.get('tanrei-dialog'));
    await expect.poll(() => isOpen(page, 'basic')).toBe(true);
    // Lit's development build keeps the warnings it issued here, so the page is known to run it.
    const isDevelopment = await page.evaluate(() => (globalThis as { litIssuedWarnings?: Set<string> }).litIssuedWarnings instanceof Set);
    expect(isDevelopment, 'the page runs Lit’s development build').toBe(true);
    for (const { id } of fixtures) {
      await host(page, id).evaluate(async (el: any, fixture) => {
        const step = async (name: string, change: () => void) => {
          (window as any).step = `${fixture} ${name}`;
          change();
          await el.updateComplete;
          await new Promise(requestAnimationFrame);
          await el.updateComplete;
        };
        if (!el.open) await step('open', () => (el.open = true));
        await step('width', () => (el.width = 'large'));
        await step('headline', () => (el.headline = `${el.headline} (changed)`));
        // A child added while it is open: the parts it fills change.
        await step('content', () => el.append(Object.assign(document.createElement('p'), { textContent: 'More content' })));
        await step('close', () => (el.open = false));
      }, id);
      await expect.poll(() => isOpen(page, id)).toBe(false);
    }
    expect(await page.evaluate(() => (window as any).seen)).toEqual([]);
  });
});

test.describe('accessibility', () => {
  test('no axe violations in light and dark, open, centred and compact, and as a destructive confirmation', async ({ page }) => {
    for (const theme of ['light', 'dark'] as const) {
      for (const id of ['icon', 'scrolling', 'compact-stacked', 'destructive-confirmation']) {
        await page.setViewportSize(dialogWindow(id));
        await mountFixtures(page, spec, { theme, icons: true, fixtures: [spec.fixtures.find((fx) => fx.id === id)!] });
        // A color is judged as it rests: the entrance draws the dialog and its scrim translucent while it plays.
        await expect.poll(() => isOpen(page, id)).toBe(true);
        await motionEnded(page);
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations, `${theme} ${id}: ${results.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`).join(', ')}`).toEqual([]);
        // The dialog's text is checked: the document is the window's height while the page's scroll is held (the
        // harness), and the box that draws the content's focus ring is drawn as no element (`focusRingBox()`), so it covers no text.
        const contrast = (kind: 'passes' | 'incomplete') => results[kind].filter((rule) => rule.id === 'color-contrast').flatMap((rule) => rule.nodes);
        expect(contrast('passes').length, `${theme} ${id}: axe checks the contrast of the dialog's text`).toBeGreaterThan(0);
        expect(contrast('incomplete').filter((node) => node.any.some((check) => (check.data as { messageKey?: string } | null)?.messageKey === 'bgOverlap')).map((node) => node.target), `${theme} ${id}: no text left unchecked as covered`).toEqual([]);
      }
    }
  });
});

test.describe('fixtures', () => {
  // One at a time in its window (640 × 640, 360 × 640 for the compact ones); the baseline is the window, because the
  // dialog and its scrim are in the top layer.
  for (const fixture of spec.fixtures) {
    test(`snapshot: ${fixture.id}`, async ({ page }) => {
      await page.setViewportSize(dialogWindow(fixture.id));
      await mountFixtures(page, spec, { icons: true, fixtures: [fixture] });
      await expect.poll(() => isOpen(page, fixture.id)).toBe(true);
      await expectBaseline(page, [spec.name, `${fixture.id}.png`]);
    });
  }
});

test.describe('accessibility: what is drawn over the content', () => {
  test('DLG-11: the box that carries the content\'s focus indicator hides no text from a contrast check — faint text is reported, the dialog\'s own colors pass', async ({ page }) => {
    // An element drawn over a text is, to axe's color-contrast, an element covering it, whatever its pointer-events: it
    // left the text incomplete ("overlapped by another element") instead of checking it, so faint text passed unseen.
    // The page is as tall as the window: a modal dialog holds the page's scroll with \`overflow: hidden\` on the root, and axe
    // takes the root's own box for a clip, so a dialog below a page shorter than the window would not be looked at.
    const lead = '<div style="block-size: 100vh"></div>';
    await mountFixtures(page, spec, { lead, fixtures: [f('marked', { open: true }, { content: '<p data-text="faint" style="margin: 0; color: #bbb">Faint text</p><p data-text="normal" style="margin: 0">Readable text</p>' })] });
    const checked = await contrastChecked(page, 'tanrei-dialog');
    expect(checked.violations, 'the faint text is reported').toEqual(['faint']);
    expect(checked.passes, 'the dialog\'s own colors pass').toEqual(expect.arrayContaining(['Discard draft?', 'The message you were writing will be deleted from this device.', 'normal']));
    expect(checked.incomplete, 'nothing is left unchecked').toEqual([]);
  });
});

test.describe('a glyph the icon set cannot draw yet', () => {
  test('DLG-30: while the icon set cannot draw the icon slot’s glyph the open dialog draws nothing in its place — never its name — and keeps its box; the headline, the text, the actions and the name stay; once it can, the glyph is drawn where it was', async ({ page }) => {
    await page.setViewportSize(dialogWindow('icon'));
    await mountFixtures(page, spec, { icons: true, fixtures: [spec.fixtures.find((fx) => fx.id === 'icon')!] });
    await expect.poll(() => isOpen(page, 'icon')).toBe(true);
    await motionEnded(page);
    await expectGlyphsHeldBack(page, [{ name: 'the icon', host: host(page, 'icon'), box: '.icon-line .icon' }], async () => {
      await expect(page.getByRole('dialog', { name: 'Delete project?' })).toHaveCount(1);
      expect(await css(dialog(page, 'icon').locator('.headline'), 'visibility')).toBe('visible');
    });
  });

  test('DLG-30: a dialog opened while the icon set cannot draw its glyph draws none of the glyph’s name, and draws the glyph once the set can', async ({ page }) => {
    await mount(page, [closed('icon')]);
    const family = await withoutIconFont(page);
    await open(page, 'icon');
    const icon = host(page, 'icon').locator('.icon-line .icon');
    const glyph = host(page, 'icon').locator('> [slot="icon"]');
    await expect.poll(() => icon.getAttribute('data-drawn')).toBeNull();
    expect(await css(glyph, 'visibility')).toBe('hidden');
    await iconFaceArrives(page, family);
    await expect.poll(() => icon.getAttribute('data-drawn')).not.toBeNull();
    expect(await css(glyph, 'visibility')).toBe('visible');
  });
});

/**
 * DLG-10: a change that only the actions see — a face of their labels arriving — is laid out in the frame that draws the
 * labels so: whether the actions are a row or a column is drawn with those labels, never a frame after them
 * (test/label-faces.ts). The content holds the dialog at its greatest width, so that nothing but the actions changes
 * size.
 */
test.describe('a change of the actions alone, laid out in the frame that draws it', () => {
  test('DLG-10: a face that arrives for the actions’ labels is drawn with the actions turned to a column in the frame it changes the labels — the dialog as wide as before', async ({ page }) => {
    const face = await lateLabelFace(page, 'dialog');
    await page.setViewportSize(WIDE);
    await mountFixtures(page, spec, { fixtures: [], reducedMotion: true, lead: face.lead });
    await page.evaluate(countDrawnFrames, '#late-face');
    await page.evaluate(
      ({ content, actions }) => {
        const element = document.createElement('tanrei-dialog');
        element.id = 'late-face';
        Object.assign(element, { open: true, headline: 'Empty the trash?' });
        element.innerHTML = `<p>${content}</p>${actions}`;
        document.body.append(element);
      },
      {
        content: 'Every item in the trash will be deleted for good, and nobody in the family will be able to bring any of them back again.',
        actions: '<tanrei-button slot="actions" dismissive>Cancel</tanrei-button><tanrei-button slot="actions" confirming>Empty the trash for good</tanrei-button>',
      },
    );
    const family = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tanrei-sys-typescale-label-font-family').trim());
    await rootTokens(page, { '--tanrei-comp-button-label-typescale-medium-font-family': `"${face.family}", ${family}` });
    // Its file asked for (WebKit says the face is in error while it is drawn in the face after it, past the face's
    // block period: its status says nothing of the load).
    await face.askedFor;
    const parts = { actions: '.actions', container: 'dialog' };
    const before = await page.evaluate(drawnSince, parts);
    expect(before, 'a row in the face after it').toMatchObject({ stacked: false });
    face.release();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(drawnSince, parts), 'the labels in the face that arrived, the actions a column, drawn whole in one frame').toEqual({ stacked: true, width: before.width, frames: 1 });
    expect(await drawnErrors(page)).toEqual([]);
  });
});
