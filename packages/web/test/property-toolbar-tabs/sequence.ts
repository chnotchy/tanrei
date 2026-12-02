// The seeded generator of src/property-toolbar-tabs.test.ts: a sequence's page and the actions a person, a product's
// script or the layout take on it, drawn from one seed, so that a failing sequence runs again as it ran. The seed, the
// number of runs and steps and the generator are the anchored surfaces' (test/property-anchored-surfaces/sequence.ts):
//
//   TANREI_PROPERTY_SEED=<n>      the base seed (a fixed one by default, so that CI runs the same sequences)
//   TANREI_PROPERTY_RUNS=<n>      how many sequences (30 by default), the toolbar and the tabs taken in turn
//   TANREI_PROPERTY_STEPS=<n>     how many steps a sequence takes (12 by default)
//   TANREI_PROPERTY_REPLAY=<json> one sequence exactly as a failure printed it — `{ "page": …, "steps": [ … ] }` —
//                                 in place of the generated ones; take steps out of its list to shrink it
//   TANREI_PROPERTY_TRACE=1       print each sequence's steps, what each emitted and what the page showed after it
import { BASE_SEED, RUNS, STEPS, random, sequenceSeed } from '../property-anchored-surfaces/sequence.js';

export { BASE_SEED, RUNS, STEPS, random, sequenceSeed };

export const COMPONENTS = ['toolbar', 'tabs'] as const;
export type Component = (typeof COMPONENTS)[number];

/** The page a sequence starts on. */
export interface PageConfig {
  component: Component;
  orientation: 'horizontal' | 'vertical';
  dir: 'ltr' | 'rtl';
  /** The length the layout offers along the axis, in px: the section's width, or a column's height. */
  length: number;
  /** The size set on the component: '' (none) for a toolbar that sets none. */
  size: string;
  reducedMotion: boolean;
  /** A toolbar: whether it holds a multiple and a single selection group, and the item whose overflow is never (-1: none). */
  groups: boolean;
  never: number;
  /** Tabs: fill or hug, panels or none, a second row of the same group, and the tab disabled at first (-1: none). */
  fullWidth: boolean;
  panels: boolean;
  shared: boolean;
  disabled: number;
  /** Tabs: the tab each row selects at first (the second row's differs, and is not the group's choice, TAB-37). */
  value: number;
}

export type Key = 'ArrowRight' | 'ArrowLeft' | 'ArrowDown' | 'ArrowUp' | 'Home' | 'End' | 'Enter' | 'Space' | 'Escape';

/** A step; `n` picks among what the page offers then (see the test's `act`), `skipped` marks one a replay could not do. */
export type Action = (
  | { kind: 'resize'; length: number }
  | { kind: 'key'; key: Key }
  | { kind: 'tab-in' }
  | { kind: 'tab'; back: boolean }
  | { kind: 'press'; n: number; row: 0 | 1 }
  | { kind: 'drag'; n: number; row: 0 | 1 }
  | { kind: 'wheel'; by: number; row: 0 | 1 }
  | { kind: 'script-value'; n: number; row: 0 | 1 }
  | { kind: 'disable'; n: number; row: 0 | 1; on: boolean }
  | { kind: 'size'; size: string }
  | { kind: 'dir' }
  | { kind: 'hide' }
  | { kind: 'show' }
  | { kind: 'overflow' }
  | { kind: 'menu-row'; n: number; how: 'press' | 'Enter' | 'Space' }
  | { kind: 'focus-elsewhere' }
) & { skipped?: boolean };

/** What the generator knows of the page before it draws a step. */
export interface Situation {
  hidden: boolean;
  /** The toolbar's overflow menu is open. */
  menuOpen: boolean;
}

/** The lengths a sequence takes, on both sides of where the items stop fitting (the toolbar's overflow, the tabs' scroll). */
export const LENGTHS: Record<Component, Record<PageConfig['orientation'], readonly number[]>> = {
  toolbar: { horizontal: [150, 200, 260, 330, 420, 560], vertical: [170, 230, 300, 400, 560] },
  tabs: { horizontal: [200, 280, 360, 480, 640, 860], vertical: [150, 220, 300] },
};
export const SIZES: Record<Component, readonly string[]> = { toolbar: ['', 'small', 'medium', 'large'], tabs: ['small', 'medium'] };
/** The toolbar's items, in reading order with its groups, and the tabs' values. */
export const TOOLBAR_ITEMS = 11;
export const TABS = 7;

export const REPLAY: { page: PageConfig; steps: Action[] } | undefined = (() => {
  const given = process.env.TANREI_PROPERTY_REPLAY;
  if (!given) return undefined;
  const parsed = JSON.parse(given) as { page: PageConfig; steps: Action[] };
  // A replay of another property test's page is that test's.
  return (COMPONENTS as readonly string[]).includes(parsed.page.component) ? parsed : undefined;
})();

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

/** The page of sequence `index`: the toolbar and the tabs in turn, the rest drawn from its seed. */
export function pageConfig(index: number, rng: () => number): PageConfig {
  const component = COMPONENTS[index % COMPONENTS.length]!;
  const orientation = rng() < 0.3 ? 'vertical' : 'horizontal';
  return {
    component,
    orientation,
    dir: rng() < 0.35 ? 'rtl' : 'ltr',
    length: pick(rng, LENGTHS[component][orientation]),
    size: pick(rng, SIZES[component]),
    reducedMotion: rng() < 0.4,
    groups: rng() < 0.6,
    never: rng() < 0.3 ? Math.floor(rng() * TOOLBAR_ITEMS) : -1,
    fullWidth: orientation === 'horizontal' && rng() < 0.35,
    panels: rng() < 0.5,
    shared: rng() < 0.45,
    disabled: rng() < 0.5 ? Math.floor(rng() * TABS) : -1,
    value: Math.floor(rng() * TABS),
  };
}

/** The next action, drawn from those that mean something on `config`'s page in `now`. */
export function nextAction(rng: () => number, config: PageConfig, now: Situation): Action {
  const choices: [number, () => Action][] = [];
  const add = (weight: number, make: () => Action) => choices.push([weight, make]);
  const toolbar = config.component === 'toolbar';
  const row = (): 0 | 1 => (config.shared && rng() < 0.4 ? 1 : 0);
  const keys: Key[] = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
  add(3, () => ({ kind: 'resize', length: pick(rng, LENGTHS[config.component][config.orientation]) }));
  add(4, () => ({ kind: 'key', key: pick(rng, keys) }));
  add(1.5, () => ({ kind: 'key', key: pick(rng, ['Enter', 'Space', 'Escape'] as const) }));
  add(3, () => ({ kind: 'tab-in' }));
  add(1, () => ({ kind: 'tab', back: rng() < 0.4 }));
  add(1, () => ({ kind: 'dir' }));
  add(0.7, () => ({ kind: 'size', size: pick(rng, SIZES[config.component]) }));
  add(1, () => ({ kind: 'disable', n: Math.floor(rng() * 64), row: row(), on: rng() < 0.6 }));
  add(0.5, () => ({ kind: 'focus-elsewhere' }));
  if (toolbar && config.groups) add(1, () => ({ kind: 'script-value', n: Math.floor(rng() * 64), row: 0 }));
  if (!toolbar) add(2, () => ({ kind: 'script-value', n: Math.floor(rng() * 64), row: row() }));
  if (now.hidden) add(4, () => ({ kind: 'show' }));
  else {
    add(1, () => ({ kind: 'hide' }));
    if (toolbar && now.menuOpen) add(4, () => ({ kind: 'menu-row', n: Math.floor(rng() * 64), how: pick(rng, ['press', 'press', 'Enter', 'Space'] as const) }));
    else add(3, () => ({ kind: 'press', n: Math.floor(rng() * 64), row: row() }));
    if (toolbar && !now.menuOpen) add(2, () => ({ kind: 'overflow' }));
    if (!toolbar) {
      add(2, () => ({ kind: 'drag', n: Math.floor(rng() * 64), row: row() }));
      add(0.8, () => ({ kind: 'wheel', by: pick(rng, [-240, -90, 90, 240]), row: row() }));
    }
  }
  const total = choices.reduce((sum, [weight]) => sum + weight, 0);
  let at = rng() * total;
  for (const [weight, make] of choices) {
    at -= weight;
    if (at < 0) return make();
  }
  return choices[choices.length - 1]![1]();
}
