// Every fixture written open — `open` or `expanded` true on the element or on an item it holds — in the page's markup,
// read by a navigation, moves nothing as the page loads (MOT-3, MOT-4, docs/architecture/motion.md): an overlay is there
// in the document's first frame without its entrance, and nothing around it fades, slides or grows into the state it
// was written in. Where the harness draws an open surface in place (the `inline` test attribute: a menu's, a select's,
// a search's view), the fixture is also loaded as the real overlay it stands for (`inline: false`, and an anchor where
// the overlay needs one), which is how a product writes it. Where a fixture cannot write what the overlay presents (a
// button with menu's menu items: `OVERLAY_CONTENT`), it is also loaded with it.
//
// What is counted is every `transitionrun` and `animationstart` in the document and in every shadow root, from before
// the first element is defined until every element has updated, the document's first paint has been counted and
// nothing moves any more (`loadOpen`, test/mounted-open.ts). A fixture whose markup alone is not the fixture (its items
// are handed over by a step in script) is not run.
//
// What each surface that appears draws is read from the page's first frame (`surfaceFrames`), and a fixture written
// open reads at least one: one that read none would check nothing there, and a surface drawn wrong in its first frames
// would pass. `NO_SURFACE` lists the open fixtures that draw none, each with why (a disclosure in the flow, a state told
// only to assistive technology, a slot a fixture cannot fill); each of them reads none, so the list only shrinks.
//
// Two lists hold what is let through:
// - `ALLOWED`: a motion that is not a transition into the state the page was written in — a cycle that runs while its
//   element is shown, a change that comes after the page has settled — each with its rule. It only shrinks.
// - `KNOWN`: a fixture that moves at load, a defect not fixed yet, with what it shows. Each is expected to fail
//   (`test.fail`): once it is fixed it fails as passing, and leaves the list. The list only shrinks.
// affected: each component — each test names in its title the component it draws; the ones that name none hold the walk together.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { type Fixture, type FixtureItem, type Spec, fixtureWindow, itemsStagedInScript, loadSpec, stageMarkup } from '../test/harness.js';
import { type MotionRun, changedFromFirstFrame, loadOpen, surfaceFrames } from '../test/mounted-open.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const inventory = JSON.parse(fs.readFileSync(path.join(repo, 'specs/inventory.json'), 'utf8')) as { components: { name: string }[] };
/** Every component that has a spec and an element here (a spec accepted ahead of its implementation has no element to mount). */
const specs: Spec[] = inventory.components
  .filter((c) => fs.existsSync(path.join(repo, `specs/${c.name}.spec.json`)) && fs.existsSync(path.join(repo, `packages/web/src/components/${c.name}`)))
  .map((c) => loadSpec(c.name));

const writtenOpen = (props: FixtureItem['props']) => props.open === true || props.expanded === true;
const holdsOpen = (items: FixtureItem[] | undefined): boolean => !!items?.some((item) => writtenOpen(item.props) || holdsOpen(item.items));

/**
 * What a product writes inside an element written open that its fixtures cannot, by spec: the overlay it presents is
 * drawn only with it. A fixture cannot fill a button with menu's menu slot, so its open fixtures draw the open form and
 * present no menu (SPB-20); written with items, the menu is presented (SPB-15), and is read from its first frame.
 */
const OVERLAY_CONTENT: Record<string, string> = {
  'button-with-menu': '<tanrei-menu-item slot="menu" label="Save as…"></tanrei-menu-item><tanrei-menu-item slot="menu" label="Save a copy"></tanrei-menu-item>',
};

/**
 * The real overlay a fixture drawn in place stands for: `inline: false` on the element and on every item written open,
 * and, where the harness draws a surface in place unless it names an anchor (a menu, a popover, a docked picker), an
 * anchor the staging draws a button for; where its fixtures cannot write what the overlay presents, that too
 * (`OVERLAY_CONTENT`).
 */
function asOverlay(spec: Spec, fixture: Fixture): Fixture {
  const off = (items: FixtureItem[] | undefined): FixtureItem[] | undefined =>
    items?.map((item) => ({ ...item, props: writtenOpen(item.props) ? { ...item.props, inline: false } : item.props, items: off(item.items) }));
  const anchored = spec.name === 'menu' || (spec.name === 'popover' && !fixture.id.startsWith('compact')) || (spec.name === 'date-time-picker' && fixture.props.presentation === 'docked');
  const props = writtenOpen(fixture.props) ? { ...fixture.props, inline: false, ...(anchored && !fixture.props.anchor ? { anchor: `anchor-${fixture.id}` } : {}) } : fixture.props;
  const content = writtenOpen(fixture.props) && OVERLAY_CONTENT[spec.name] ? { content: `${fixture.content ?? ''}${OVERLAY_CONTENT[spec.name]}` } : {};
  return { ...fixture, props, items: off(fixture.items), ...content };
}

/** What a fixture written open is loaded as: as written, and — where that is another document — as the real overlay. */
function forms(spec: Spec, fixture: Fixture): { form: string; fixture: Fixture }[] {
  const overlay = asOverlay(spec, fixture);
  const differs = stageMarkup(spec, overlay, '') !== stageMarkup(spec, fixture, '');
  const form = OVERLAY_CONTENT[spec.name] ? ', as the real overlay (its menu’s items written in),' : ', as the real overlay (inline false),';
  return [{ form: '', fixture }, ...(differs ? [{ form, fixture: overlay }] : [])];
}

/**
 * The motions at load that are not a transition into the state the page was written in, each with its rule. A motion
 * is let through when `run` says it is one of them, in the specs `spec` names (every spec where it names none).
 */
const ALLOWED: { spec?: string; run: (run: MotionRun) => boolean; rule: string }[] = [
  // A cycle, not a change of state: it runs for as long as the indicator is shown (a fixture that is loading).
  { run: (run) => run.host === 'tanrei-loading-indicator' && run.name === 'ring-turn', rule: 'LDG-1, LDG-12: a loading indicator turns while it is shown' },
  // So is a skeleton's pulse, which begins once its show delay has passed (an image preview's image that has not loaded).
  { run: (run) => run.on.split('.').includes('tanrei-skeleton-placeholder') && run.name === 'tanrei-skeleton-pulse', rule: 'SKL-8, SKL-12: a skeleton pulses while it is shown' },
  // The image is the browser's to load: where it loads after the controls have settled, what its loading enables is a
  // change of state, and moves (image-preview.test.ts holds that it changes at once where the control still settles).
  // The zoom-in control is disabled until the image has loaded; a preview written zoomed takes its zoom once the image
  // has loaded, and only then is its zoom-out control enabled.
  {
    spec: 'image-preview',
    run: (run) => ['tanrei-button.zoom-in', 'tanrei-button.zoom-out'].includes(run.owner) && ['color', 'background-color'].includes(run.name),
    rule: 'IMP-12, IMP-13, MOT-1: a zoom control enabled by the image loading after the page has settled moves to enabled',
  },
];

/** Fixtures that move at load, by `<spec>/<fixture>` (with `+overlay` for the real overlay), with what they show: a defect, not fixed yet. Only shrinks. */
const KNOWN: Record<string, string> = {
  // In a 480 px window, the docked time picker's first frame (frame 2 or 3) has it 388.28 px wide (Firefox and WebKit
  // 380.28) with its left edge at 91.72 px (170.48, 171.72): the first placement wrote the anchor's start edge from a
  // width read before the surface took its own, and the fit-content surface shrank into the room right of that edge
  // (91.72 + 388.28 = 480). A later placement (the follow loop) reads it at the window's cap, 464 px, and moves it to
  // 8 px (WebKit 11.72): it jumps with no motion. Every element's max-content width is the same in both frames. What is
  // missing: the first placement measures the width the surface draws at rest before it writes the edge.
  'date-time-picker/docked-time+overlay':
    'DTM-2, MOT-4: the docked time picker is drawn in its first frame 388 px wide at 92 px, and jumps to 464 px at 8 px once it is placed again',
};

/**
 * The open fixtures that draw no surface that appears, by `<spec>` (every fixture of it) or `<spec>/<fixture>`, with
 * `+overlay` for the real overlay, each with why. Every other open fixture reads at least one surface, and each of these
 * reads none.
 */
const NO_SURFACE: Record<string, string> = {
  accordion: 'ACC-13: an item written open shows its content in the flow, the item grown to its height: a disclosure, not a surface that appears',
  'tree-view': 'TRV-11: a parent written open shows the rows under it in the flow: a disclosure, not a surface that appears',
  'table-of-contents': 'TOC-26: the compact presentation written open shows its list in the flow below its row, the block grown: a disclosure, not a surface that appears',
  snackbar: 'SNK-24: a snackbar written expanded shows its whole message, its bar grown in place: not a surface that appears',
  handle: 'HDL-22: expanded is a state the handle tells assistive technology; what it switches is the product’s to draw',
  'navigation-drawer/responsive-medium':
    'NVD-40: in its medium window a responsive drawer is a collapsible modal drawer’s column, closed: a region of the layout, written open only by the group it holds',
  'button-with-menu': 'SPB-20: a fixture cannot fill the menu slot, so its open form presents no menu; with its menu’s items written in (`OVERLAY_CONTENT`) the menu is read',
};

const noSurface = (spec: Spec, id: string, overlay: boolean): string | undefined => {
  const plus = overlay ? '+overlay' : '';
  return NO_SURFACE[`${spec.name}/${id}${plus}`] ?? NO_SURFACE[`${spec.name}${plus}`];
};

const allowed = (spec: Spec) => (run: MotionRun) => ALLOWED.some((a) => (a.spec === undefined || a.spec === spec.name) && a.run(run));

for (const spec of specs) {
  for (const written of spec.fixtures.filter((f) => writtenOpen(f.props) || holdsOpen(f.items))) {
    for (const { form, fixture } of forms(spec, written)) {
      test(`${spec.name}: ${fixture.id}${form} written open in the page's markup moves nothing as the page loads (MOT-3, MOT-4)`, async ({ page }) => {
        test.skip(itemsStagedInScript(spec, fixture), 'its items are handed over by a step in script: its markup alone is not the fixture');
        const known = KNOWN[`${spec.name}/${fixture.id}${form ? '+overlay' : ''}`];
        test.fail(!!known, known);
        const window = fixtureWindow(spec, fixture);
        if (window) await page.setViewportSize(window);
        const runs = await loadOpen(page, spec, { icons: true, fixtures: [fixture] });
        expect(runs.filter((run) => !allowed(spec)(run))).toEqual([]);
        const read = surfaceFrames(page).filter((surface) => surface.rest !== null).map((surface) => surface.surface);
        const none = noSurface(spec, fixture.id, !!form);
        if (none) expect(read, `it draws no surface that appears: ${none}`).toEqual([]);
        else expect(read.length, 'a surface that appears is drawn, and read from its first frame').toBeGreaterThan(0);
        expect(changedFromFirstFrame(surfaceFrames(page)), 'each surface that appears draws in its first frame what it draws at rest').toEqual([]);
      });
    }
  }
}

test('every entry of NO_SURFACE names an open fixture loaded here', () => {
  const loaded = specs.flatMap((spec) =>
    spec.fixtures
      .filter((f) => writtenOpen(f.props) || holdsOpen(f.items))
      .flatMap((written) => forms(spec, written).map(({ form, fixture }) => ({ spec: spec.name, id: fixture.id, plus: form ? '+overlay' : '' }))),
  );
  const names = (key: string) => loaded.some(({ spec, id, plus }) => key === `${spec}/${id}${plus}` || key === `${spec}${plus}`);
  expect(Object.keys(NO_SURFACE).filter((key) => !names(key))).toEqual([]);
});
