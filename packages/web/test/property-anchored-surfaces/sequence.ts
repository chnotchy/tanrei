// The seeded generator of src/property-anchored-surfaces.test.ts: a sequence's page and the actions a person, a
// product's script or the window take on it, drawn from one seed, so that a failing sequence runs again as it ran.
// The seed, the number of runs and steps, a replay and a trace are the knobs every property test shares
// (test/property/seeded.ts); here `TANREI_PROPERTY_RUNS` takes the components in turn.
import { pick, replayed, weighted } from '../property/seeded.js';

export { BASE_SEED, RUNS, STEPS, random, sequenceSeed } from '../property/seeded.js';

/** The components whose surface stands against an anchor. */
export const COMPONENTS = ['popover', 'menu', 'select', 'combobox', 'date-time-picker'] as const;
export type Component = (typeof COMPONENTS)[number];

/** The page a sequence starts on. */
export interface PageConfig {
  component: Component;
  /** What holds the anchor, and is hidden then shown: a section (`hidden` or `visibility: hidden`) or a non-modal `<dialog>`. */
  container: 'section' | 'dialog';
  /** Whether the component's element stands in that container beside its anchor, or after it in the page. */
  inside: boolean;
  /** The container's start inset, in per cent of the stage's width (held inside the window), and its top, in px. */
  x: number;
  y: number;
  width: number;
  height: number;
  dir: 'ltr' | 'rtl';
  reducedMotion: boolean;
}

/** A step; `skipped` marks one a replay ran where there was nothing to do it on (an opener not drawn). */
export type Action = (
  | { kind: 'press-opener' }
  | { kind: 'key-opener'; key: string }
  | { kind: 'script-open' }
  | { kind: 'script-close' }
  | { kind: 'escape' }
  | { kind: 'press-outside' }
  | { kind: 'focus-elsewhere' }
  | { kind: 'tab'; back: boolean }
  | { kind: 'resize'; width: number; height: number }
  | { kind: 'dir' }
  | { kind: 'scroll'; to: 'top' | 'near' | 'out' }
  | { kind: 'hide'; how: 'hidden' | 'visibility' | 'close' }
  | { kind: 'show' }
) & { skipped?: boolean };

/** What the generator knows of the page before it draws a step: what is open, hidden and scrolled. */
export interface Situation {
  open: boolean;
  hidden: boolean;
  /** The anchor is scrolled out of the window. */
  scrolledOut: boolean;
}

/** Window sizes, on both sides of the popover's compact width (600 in the default system). */
export const WINDOWS = [
  { width: 400, height: 560 },
  { width: 640, height: 480 },
  { width: 800, height: 600 },
  { width: 1024, height: 768 },
  { width: 1280, height: 520 },
] as const;

export const REPLAY = replayed<PageConfig, Action>();

/** The page of sequence `index`: its component in turn, the rest drawn from its seed. */
export function pageConfig(index: number, rng: () => number): PageConfig {
  const component = COMPONENTS[index % COMPONENTS.length]!;
  const window = pick(rng, WINDOWS);
  return {
    component,
    container: rng() < 0.5 ? 'section' : 'dialog',
    inside: rng() < 0.5,
    x: Math.round(rng() * 90),
    y: 64 + Math.round(rng() * 340),
    width: window.width,
    height: window.height,
    dir: rng() < 0.3 ? 'rtl' : 'ltr',
    reducedMotion: rng() < 0.5,
  };
}

/**
 * The next action, drawn from those that mean something in `now`: an opening while the surface is closed, a closing
 * while it is open, the anchor hidden while it is in the window and shown again while it is hidden. An opening by the
 * product is drawn while the anchor is hidden too (the surface then waits for it); none is drawn while the anchor is
 * scrolled out of the window, and the anchor is not hidden while it is (what each surface owes then is the spec's
 * POP-5 and SEL-24, read where they say it). `pressWhileOpen: false` draws no press on the opener of an open surface.
 */
export function nextAction(rng: () => number, component: Component, container: PageConfig['container'], now: Situation, { pressWhileOpen = true }: { pressWhileOpen?: boolean } = {}): Action {
  const choices: [number, () => Action][] = [];
  const add = (weight: number, make: () => Action) => choices.push([weight, make]);
  const keyed = component === 'menu' || component === 'select' || component === 'combobox';
  if (!now.open && !now.hidden && !now.scrolledOut) {
    add(3, () => ({ kind: 'press-opener' }));
    add(3, () => ({ kind: 'key-opener', key: pick(rng, component === 'select' ? ['Enter', 'Space', 'ArrowDown', 'ArrowUp'] : component === 'combobox' ? ['ArrowDown', 'ArrowUp'] : ['Enter', 'Space']) }));
  }
  if (!now.open && !now.scrolledOut) add(now.hidden ? 4 : 2, () => ({ kind: 'script-open' }));
  if (now.open) {
    if (pressWhileOpen && !now.hidden && !now.scrolledOut) add(2, () => ({ kind: 'press-opener' }));
    add(1, () => ({ kind: 'script-close' }));
    add(2, () => ({ kind: 'escape' }));
    add(2, () => ({ kind: 'press-outside' }));
    add(2, () => ({ kind: 'focus-elsewhere' }));
    if (keyed) add(1, () => ({ kind: 'tab', back: rng() < 0.3 }));
  } else {
    add(0.5, () => ({ kind: 'escape' }));
    add(0.5, () => ({ kind: 'press-outside' }));
  }
  add(2, () => ({ kind: 'resize', ...pick(rng, WINDOWS) }));
  add(1.5, () => ({ kind: 'dir' }));
  if (!now.hidden) add(1.5, () => ({ kind: 'scroll', to: now.scrolledOut ? pick(rng, ['top', 'near'] as const) : pick(rng, ['top', 'near', 'out'] as const) }));
  if (now.hidden) add(4, () => ({ kind: 'show' }));
  else if (!now.scrolledOut) add(1.5, () => ({ kind: 'hide', how: container === 'dialog' ? 'close' : pick(rng, ['hidden', 'visibility'] as const) }));
  return weighted(rng, choices);
}
