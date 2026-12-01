// The seeded generator of src/property-anchored-surfaces.test.ts: a sequence's page and the actions a person, a
// product's script or the window take on it, drawn from one seed, so that a failing sequence runs again as it ran.
//
//   TANREI_PROPERTY_SEED=<n>      the base seed (a number; a fixed one by default, so that CI runs the same sequences)
//   TANREI_PROPERTY_RUNS=<n>      how many sequences (30 by default), the components taken in turn
//   TANREI_PROPERTY_STEPS=<n>     how many steps a sequence takes (12 by default)
//   TANREI_PROPERTY_REPLAY=<json> one sequence exactly as a failure printed it — `{ "page": …, "steps": [ … ] }` —
//                                 in place of the generated ones; take steps out of its list to shrink it
//   TANREI_PROPERTY_TRACE=1       print each sequence's steps, what each emitted and what the page showed after it
//                                 (the same text is attached to every result as `steps`)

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

/** mulberry32: a small generator of 32-bit state, the same numbers in every engine and on every machine. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed of sequence `index` under the base seed `base`. */
export const sequenceSeed = (base: number, index: number): number => (Math.imul(base ^ 0x9e3779b9, 2654435761) + Math.imul(index + 1, 0x85ebca6b)) >>> 0;

const int = (env: string | undefined, fallback: number) => {
  const n = Number(env);
  return env !== undefined && env !== '' && Number.isInteger(n) ? n : fallback;
};

export const BASE_SEED = int(process.env.TANREI_PROPERTY_SEED, 20261201);
export const RUNS = int(process.env.TANREI_PROPERTY_RUNS, 30);
export const STEPS = int(process.env.TANREI_PROPERTY_STEPS, 12);
export const REPLAY: { page: PageConfig; steps: Action[] } | undefined = process.env.TANREI_PROPERTY_REPLAY ? JSON.parse(process.env.TANREI_PROPERTY_REPLAY) : undefined;

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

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
  const total = choices.reduce((sum, [weight]) => sum + weight, 0);
  let at = rng() * total;
  for (const [weight, make] of choices) {
    at -= weight;
    if (at < 0) return make();
  }
  return choices[choices.length - 1]![1]();
}
