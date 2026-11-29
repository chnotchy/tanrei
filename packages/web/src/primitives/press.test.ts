// The press, tested once over the controls that take it (`PressController`, src/primitives/press.ts) and the rules that
// keep their text from selection: a press is never a selection of the control's text nor the start of a drag of it.
// And what a press is answered with, kept from the last press of its scope, against the cascade it follows (below).
//
// WebKit reads `-webkit-user-select` and not `user-select`, and takes a press held on a selection of the page that
// reaches across a control for a drag of the selected text: the page then gets no pointerup, no pointercancel and no
// mouseup, and the control stays pressed. The menu's and the main action button's own tests (MNU-15, MAB-8) hold the
// same for them; what the browser offers to drag by itself — a link's address — is held by the links' tests (MNU-53,
// BRC-22). `test/user-select.test.mjs` holds that every rule in the sources writes both names.
import { expect, test } from '@playwright/test';
import { loadSpec, mountFixtures, resolveToken, rootTokens } from '../../test/harness.js';
import { expectKeyPressOutlastsPointer } from '../../test/key-press-pointer-leaves.js';

/** A component, the fixture that draws it, the element in it that is pressed and kept from selection, and the behaviour id of its pressed state. */
const SUBJECTS: readonly (readonly [component: string, fixture: string, pressed: string, id: string])[] = [
  ['button', 'filled-medium', 'button', 'BTN-8'],
  ['chip', 'action-outlined', '.container', 'CHP-8'],
  ['segmented-button', 'single', '.container', 'SEG-9'],
  ['stepper', 'pressable-visited', 'button.container', 'SPR-14'],
  ['button-with-menu', 'filled-medium', 'button', 'SPB-9'],
  ['fab-menu', 'filled-closed', '.toggle', 'FBM-8'],
  ['snackbar', 'action', '.control', 'SNK-5'],
  ['file-item', 'row-interactive', '.body.pressable', 'FIT-15'],
  ['file-item', 'row', '.action', 'FIT-15'],
  ['search', 'trigger', '.trigger', 'SRC-19'],
  ['navigation-bar', 'four-destinations', '.cell', 'NVB-8'],
  ['navigation-drawer', 'standard', '.cell', 'NVD-8'],
  ['list', 'interactive', '.row.p', 'LST-12'],
  ['checkbox', 'unselected', '.root', 'CHK-9'],
  ['radio-button', 'unselected', '.root', 'RAD-11'],
  ['switch', 'unselected', '.root', 'SWT-7'],
  ['tabs', 'primary', '.tab', 'TAB-8'],
  ['card', 'outlined-interactive', '.container', 'CRD-8'],
];

/** Longer than an engine waits before it takes a held press for a drag of the selected text. */
const HELD = 400;

for (const [component, fixture, pressed, id] of SUBJECTS) {
  test(`${id}: a press on ${component}'s ${pressed} is never a selection of its text nor the start of a drag — kept from selection under both names, and a press held on it inside a selection of the page that reaches across it ends with the pointer`, async ({ page }) => {
    const spec = loadSpec(component);
    await mountFixtures(page, spec, { fixtures: spec.fixtures.filter((f) => f.id === fixture) });
    const stage = page.locator(`[data-fixture="${fixture}"]`);
    const target = stage.locator(pressed).first();
    await stage.evaluate((el) => {
      el.insertAdjacentHTML('beforebegin', '<p id="before">Text before the control</p>');
      el.insertAdjacentHTML('afterend', '<p id="after">Text after the control</p>');
      const seen: string[] = ((window as any).seen = []);
      for (const type of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(type, () => seen.push(type), true);
      // The drag an engine would begin, had the control not refused it.
      window.addEventListener('dragstart', (event) => seen.push(event.defaultPrevented ? 'dragstart:refused' : 'dragstart'));
    });
    // Safari reads the prefixed name only; the other engines the standard one.
    expect(await target.evaluate((el) => ((style) => [(style as any).webkitUserSelect ?? 'none', style.userSelect ?? 'none'])(getComputedStyle(el)))).toEqual(['none', 'none']);
    // A selection of the page that reaches across the control, from the text before it to the text after it.
    await page.evaluate(() => {
      const range = document.createRange();
      range.setStart(document.getElementById('before')!.firstChild!, 0);
      range.setEnd(document.getElementById('after')!.firstChild!, 4);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await page.locator('#after').scrollIntoViewIfNeeded();
    // A press held on the control inside that selection, then moved off it, is a press: it ends where the pointer ends it.
    await target.hover();
    await page.mouse.down();
    await expect(stage.locator('[data-pressed]')).toHaveCount(1);
    await page.waitForTimeout(HELD);
    await page.mouse.move(0, 0, { steps: 4 });
    await page.mouse.up();
    await expect(stage.locator('[data-pressed]')).toHaveCount(0);
    // The pointer's own end reached the page: its pointerup — or, where the engine began a drag at a part of the control
    // that is not the pressed element (a selection control's label, in Chromium and Firefox), the pointercancel it sends
    // with the drag. WebKit sent neither after a drag began, and the control stayed pressed.
    expect((await page.evaluate(() => (window as any).seen.join(' '))).replace(' dragstart:refused', '')).toMatch(/^pointerdown (pointerup|dragstart pointercancel)$/);
  });
}

// A press by a key is the key's: a pointer that rests over the control and leaves it — the mouse moved, or the control
// moved out from under it — ends no press it did not make. The key's press lasts until its keyup, as the platform's
// own button keeps `:active` under Space held wherever the pointer goes (test/key-press-pointer-leaves.ts).
for (const [component, fixture, pressed, id] of SUBJECTS) {
  test(`${id}: a press of ${component}'s ${pressed} by Space is kept while the key is down, though the pointer resting over it leaves`, async ({ page }) => {
    const spec = loadSpec(component);
    await mountFixtures(page, spec, { fixtures: spec.fixtures.filter((f) => f.id === fixture) });
    await expectKeyPressOutlastsPointer(page, { control: page.locator(`[data-fixture="${fixture}"]`).locator(pressed).first() });
  });
}

// And the other way round: a key that goes down and up while the pointer holds the control down ends no press of the
// pointer's, which ends where the pointer ends it.
test('BTN-8: a press held by the pointer is kept while Space goes down and up on the control, and ends with the pointer', async ({ page }) => {
  const spec = loadSpec('button');
  await mountFixtures(page, spec, { fixtures: spec.fixtures.filter((f) => f.id === 'filled-medium') });
  await rootTokens(page, { '--tanrei-sys-motion-duration-press-hold': '0ms' });
  const button = page.locator('[data-fixture="filled-medium"] button').first();
  await button.focus();
  await button.hover();
  await page.mouse.down();
  await expect(button).toHaveAttribute('data-pressed');
  await page.keyboard.down(' ');
  await page.keyboard.up(' ');
  expect(await button.getAttribute('data-pressed'), 'the key that came up ended no press of the pointer, which is still down').not.toBeNull();
  await page.mouse.up();
  await expect(button).not.toHaveAttribute('data-pressed');
});

// What a press is answered with is kept for the scope it was read in (src/primitives/press-answer.ts): the next press
// there reads nothing of the cascade in its task, and still answers as the cascade says. A switch the page watches —
// a token on the root, a scope's own style, a stylesheet put in — is answered in the press that follows it in the same
// task; one it does not watch (a class that brings a rule in) is read again in the read phase of the press's first
// frame, and drawn there: the feedback and the press-hold alike.
test('BTN-9: a press answers as sys.behavior.pressed-feedback names now, though what the last press read is kept — a switch in the same task on the root, on a scope or by a stylesheet at once, one nothing watches by the first frame; the press-hold too', async ({ page }) => {
  const spec = loadSpec('button');
  await mountFixtures(page, spec, { fixtures: spec.fixtures.filter((f) => f.id === 'filled-medium') });
  const seen = await page.locator('[data-fixture="filled-medium"]').evaluate(async (stage: HTMLElement) => {
    const FEEDBACK = '--tanrei-sys-behavior-pressed-feedback';
    const button = stage.querySelector('tanrei-button')!.shadowRoot!.querySelector('button')!;
    const root = document.documentElement;
    const at = button.getBoundingClientRect();
    const init = { bubbles: true, composed: true, button: 0, pointerType: 'mouse', clientX: at.x + 4, clientY: at.y + 4 };
    let reads = 0;
    const own = window.getComputedStyle;
    window.getComputedStyle = (...args: Parameters<typeof getComputedStyle>) => (reads++, own.apply(window, args));
    /** A press and its release, after `switching` in the same task: what it shows at once, and the cascade reads it made. */
    const press = (switching?: () => void) => {
      switching?.();
      const from = reads;
      button.dispatchEvent(new PointerEvent('pointerdown', init));
      const shown = { pressed: button.dataset.pressed, reads: reads - from };
      button.dispatchEvent(new PointerEvent('pointerup', init));
      return shown;
    };
    /** What the press shows in its first frame: after that frame's layout and its read phase, before its paint. */
    const firstFrame = () =>
      new Promise<string | undefined>((done) =>
        requestAnimationFrame(() => {
          const observer = new ResizeObserver(() => (observer.disconnect(), done(button.dataset.pressed)));
          observer.observe(root);
        }),
      );
    const sheet = (css: string) => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.append(style);
    };
    const first = press();
    const again = press();
    const onRoot = press(() => root.style.setProperty(FEEDBACK, 'dim'));
    const onScope = press(() => stage.style.setProperty(FEEDBACK, 'none'));
    const scopeLeft = press(() => stage.style.removeProperty(FEEDBACK));
    const bySheet = press(() => sheet(`[data-fixture] { ${FEEDBACK}: overlay; }`));
    // A rule a class brings in: put in (watched) and kept, then brought in by the class (not watched).
    sheet(`.quiet { ${FEEDBACK}: none; --tanrei-sys-motion-duration-press-hold: 900ms; }`);
    press();
    const start = performance.now();
    const unwatched = press(() => stage.classList.add('quiet'));
    const drawn = await firstFrame();
    // Released at once, the press is held for the press-hold that frame read: 900 ms, not the kept one.
    const held = await new Promise<number>((done) => {
      const look = () => (button.dataset.pressed === undefined ? done(performance.now() - start) : setTimeout(look, 5));
      look();
    });
    window.getComputedStyle = own;
    return { first, again, onRoot, onScope, scopeLeft, bySheet, unwatched, drawn, held };
  });
  expect(seen.first.pressed, 'the first press reads the cascade').toBe('overlay');
  expect(seen.first.reads).toBeGreaterThan(0);
  expect(seen.again, 'the next press uses what it read, and reads nothing in its task').toEqual({ pressed: 'overlay', reads: 0 });
  expect(seen.onRoot.pressed, 'a token on the root, in the same task').toBe('dim');
  expect(seen.onScope.pressed, 'a token on the stage, in the same task').toBe('none');
  expect(seen.scopeLeft.pressed, 'the stage’s token taken away: the root’s').toBe('dim');
  expect(seen.bySheet.pressed, 'a stylesheet put in, in the same task').toBe('overlay');
  expect(seen.unwatched, 'a class nothing watches: the kept answer at once, read nowhere in the task').toEqual({ pressed: 'overlay', reads: 0 });
  expect(seen.drawn, 'and what the cascade says in the press’s first frame').toBe('none');
  expect(seen.held, 'held for the press-hold read in that frame').toBeGreaterThanOrEqual(899);
});

// The press-hold a scope keeps is what the carrier of the control pressed last said, and a carrier the product can
// style says what the product's rules make of it (a trail's links under `transition: none`: 0 s). A press answered from
// that, and released in its own task — a key that opens a menu and takes focus into it — is held for the press-hold of
// its own carrier, which its first frame reads: the one kept from another control would end it at once.
test('BTN-8: a press released in its own task is held for its own press-hold, whatever the control pressed before it in the scope held', async ({ page }) => {
  const spec = loadSpec('button');
  await mountFixtures(page, spec, { fixtures: spec.fixtures.filter((f) => f.id === 'filled-medium' || f.id === 'outlined-medium') });
  const hold = await resolveToken(page, '--tanrei-sys-motion-duration-press-hold', 'duration');
  const seen = await page.evaluate(async () => {
    const [unheld, button] = ['filled-medium', 'outlined-medium'].map((id) => document.querySelector(`[data-fixture="${id}"] tanrei-button`)!.shadowRoot!);
    // The first button's carrier made to hold nothing, as a product's rule does to a carrier it reaches.
    const style = document.createElement('style');
    style.textContent = '.label > slot { transition-delay: 0s !important; }';
    unheld!.append(style);
    const frames = (n: number): Promise<void> => new Promise((done) => (n ? requestAnimationFrame(() => void frames(n - 1).then(done)) : done()));
    const tap = (root: ShadowRoot) => {
      const target = root.querySelector('button')!;
      const at = target.getBoundingClientRect();
      const init = { bubbles: true, composed: true, button: 0, pointerType: 'mouse', clientX: at.x + 4, clientY: at.y + 4 };
      target.dispatchEvent(new PointerEvent('pointerdown', init));
      target.dispatchEvent(new PointerEvent('pointerup', init));
      return target;
    };
    tap(unheld!);
    // Its press read again in its first frame: what the scope keeps is its carrier's 0 s.
    await frames(3);
    const start = performance.now();
    const pressed = tap(button!);
    const shown = pressed.dataset.pressed;
    const held = await new Promise<number>((done) => {
      const look = () => (pressed.dataset.pressed === undefined ? done(performance.now() - start) : setTimeout(look, 5));
      look();
    });
    return { shown, held };
  });
  expect(seen.shown, 'still shown after the release in the task of the press').toBe('overlay');
  expect(seen.held, 'held for its own press-hold').toBeGreaterThanOrEqual(hold - 1);
});
