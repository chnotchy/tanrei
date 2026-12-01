// The seeded generator of src/property-navigation-drawer.test.ts: a sequence's page — a navigation drawer in one of its
// presentations — and the actions a person, a product's script or the window take on it, drawn from one seed, so that
// a failing sequence runs again as it ran. The seed, the number of runs and steps, a replay and a trace are the knobs
// every property test shares (test/property/seeded.ts); here `TANREI_PROPERTY_RUNS` takes the presentations in turn.
import { pick, replayed, weighted } from '../property/seeded.js';

export { BASE_SEED, RUNS, STEPS, TRACE, random, sequenceSeed } from '../property/seeded.js';

/**
 * What the drawer is: `standard` beside the content; `modal` over it; `collapsible`, a modal drawer whose column stands
 * in the layout (NVD-40); `responsive`, chosen by the window's width (NVD-53); `held`, a responsive drawer in an app
 * shell whose header is filled, drawn below the header and never a top-layer dialog (NVD-19, NVD-23).
 */
export const PRESENTATIONS = ['standard', 'modal', 'collapsible', 'responsive', 'held'] as const;
export type Presentation = (typeof PRESENTATIONS)[number];

/** The top-level destinations, the group after the ninth of them, and the destinations in the group. */
export const TOP = Array.from({ length: 18 }, (_, i) => `d${i}`);
export const GROUPED = ['a0', 'a1', 'a2', 'a3'];
export const GROUP_AFTER = 9;

/** The page a sequence starts on. */
export interface PageConfig {
  presentation: Presentation;
  /** A standard, responsive or held drawer with a collapsed form too; a `collapsible` one always has it, a `modal` one never. */
  collapsible: boolean;
  /** Written open in the page's markup. */
  open: boolean;
  /** A standard or responsive drawer drawn in its collapsed form while it can be (`expanded` false). */
  collapsed: boolean;
  /** What holds the drawer, and is hidden then shown: a section, a non-modal `<dialog>`, or (held) the app shell. */
  container: 'section' | 'dialog' | 'shell';
  /** Whether that container stays at the window's top while the page scrolls, or scrolls with it. */
  sticky: boolean;
  /** The selected destination: one of the top level, or one in the group (shown by the group's row while it is closed, NVD-47). */
  value: string;
  groupOpen: boolean;
  width: number;
  height: number;
  dir: 'ltr' | 'rtl';
  reducedMotion: boolean;
}

/** How a control is activated: a pointer's press, or the keyboard on the focused control. */
export type By = 'pointer' | 'Enter' | 'Space';

/** A step; `skipped` marks one a replay ran where there was nothing to do it on (a control not drawn). */
export type Action = (
  | { kind: 'menu'; by: By }
  | { kind: 'shell-menu'; by: By }
  | { kind: 'opener' }
  | { kind: 'script-open' }
  | { kind: 'script-close' }
  | { kind: 'escape' }
  | { kind: 'press-outside' }
  /** `at` picks among the destinations wholly in view; `chosen` is the one it picked, as the step ran. */
  | { kind: 'select'; by: By; at: number; chosen?: string }
  | { kind: 'group'; by: By }
  | { kind: 'tab'; back: boolean }
  | { kind: 'resize'; width: number; height: number }
  | { kind: 'dir' }
  | { kind: 'scroll-page'; delta: number }
  | { kind: 'scroll-drawer'; delta: number }
  | { kind: 'hide'; how: 'hidden' | 'visibility' | 'close' }
  | { kind: 'show' }
) & { skipped?: boolean };

/** What the generator knows of the page before it draws a step. */
export interface Situation {
  open: boolean;
  hidden: boolean;
}

/**
 * Window sizes on both sides of the window classes' breakpoints — breakpoint.collapsed (600) and breakpoint.expanded
 * (1024) in the default system — and one each side of them, low and tall enough for the items to scroll in each.
 */
export const WINDOWS = [
  { width: 400, height: 560 },
  { width: 599, height: 640 },
  { width: 600, height: 480 },
  { width: 800, height: 600 },
  { width: 1023, height: 700 },
  { width: 1024, height: 560 },
  { width: 1280, height: 800 },
] as const;

export const REPLAY = replayed<PageConfig, Action>();

/** The page of sequence `index`: its presentation in turn, the rest drawn from its seed. */
export function pageConfig(index: number, rng: () => number): PageConfig {
  const presentation = PRESENTATIONS[index % PRESENTATIONS.length]!;
  const window = pick(rng, WINDOWS);
  const collapsible = presentation === 'collapsible' ? true : presentation === 'modal' ? false : rng() < 0.6;
  return {
    presentation,
    collapsible,
    open: rng() < 0.3,
    collapsed: collapsible && rng() < 0.4,
    container: presentation === 'held' ? 'shell' : rng() < 0.5 ? 'section' : 'dialog',
    sticky: rng() < 0.5,
    value: rng() < 0.25 ? pick(rng, GROUPED) : pick(rng, TOP),
    groupOpen: rng() < 0.4,
    width: window.width,
    height: window.height,
    dir: rng() < 0.3 ? 'rtl' : 'ltr',
    reducedMotion: rng() < 0.5,
  };
}

const BY: readonly By[] = ['pointer', 'pointer', 'Enter', 'Space'];

/**
 * The next action, drawn from those that mean something in `now`: the drawer's controls whether or not they are
 * drawn (a step on a control that is not is skipped as it runs), a product's opening while it is closed and closing
 * while it is open, the container shown again while it is hidden.
 */
export function nextAction(rng: () => number, config: PageConfig, now: Situation): Action {
  const choices: [number, () => Action][] = [];
  const add = (weight: number, make: () => Action) => choices.push([weight, make]);
  const held = config.presentation === 'held';
  if (!now.hidden) {
    add(2.5, () => ({ kind: 'menu', by: pick(rng, BY) }));
    if (held) add(3, () => ({ kind: 'shell-menu', by: pick(rng, BY) }));
    else if (!now.open) add(2.5, () => ({ kind: 'opener' }));
    add(3, () => ({ kind: 'select', by: pick(rng, BY), at: rng() }));
    add(1, () => ({ kind: 'group', by: pick(rng, BY) }));
    add(1.5, () => ({ kind: 'press-outside' }));
    add(1, () => ({ kind: 'tab', back: rng() < 0.4 }));
    add(1, () => ({ kind: 'scroll-drawer', delta: pick(rng, [-3000, -300, 300, 3000]) }));
    add(1, () => ({ kind: 'scroll-page', delta: pick(rng, [-800, 400, 800]) }));
  }
  add(now.open ? 1 : 2, () => ({ kind: 'script-open' }));
  add(now.open ? 2 : 0.5, () => ({ kind: 'script-close' }));
  add(now.open ? 2 : 0.5, () => ({ kind: 'escape' }));
  add(2.5, () => ({ kind: 'resize', ...pick(rng, WINDOWS) }));
  add(1, () => ({ kind: 'dir' }));
  if (!held) {
    if (now.hidden) add(4, () => ({ kind: 'show' }));
    else add(1, () => ({ kind: 'hide', how: config.container === 'dialog' ? 'close' : pick(rng, ['hidden', 'visibility'] as const) }));
  }
  return weighted(rng, choices);
}
