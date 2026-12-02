// What every property test of the web package draws its sequences from: one seeded generator, the same numbers in
// every engine and on every machine, so that a failing sequence runs again as it ran. Each test keeps its own pages
// and actions (test/property-<name>/sequence.ts); these are the knobs they share.
//
//   TANREI_PROPERTY_SEED=<n>      the base seed (a number; a fixed one by default, so that CI runs the same sequences)
//   TANREI_PROPERTY_RUNS=<n>      how many sequences (30 by default)
//   TANREI_PROPERTY_STEPS=<n>     how many steps a sequence takes (12 by default)
//   TANREI_PROPERTY_REPLAY=<json> one sequence exactly as a failure printed it — `{ "page": …, "steps": [ … ] }` —
//                                 in place of the generated ones; take steps out of its list to shrink it
//   TANREI_PROPERTY_TRACE=1       print each sequence's steps, what each emitted and what the page showed after it
//                                 (the same text is attached to every result as `steps`)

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
export const TRACE = !!process.env.TANREI_PROPERTY_TRACE;

/** The sequence `TANREI_PROPERTY_REPLAY` names, as a failure printed it, or nothing. */
export function replayed<Page, Step>(): { page: Page; steps: Step[] } | undefined {
  return process.env.TANREI_PROPERTY_REPLAY ? JSON.parse(process.env.TANREI_PROPERTY_REPLAY) : undefined;
}

/** One of `list`, drawn from `rng`. */
export const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

/** One of the weighted `choices`, drawn from `rng` (each weight against their sum). */
export function weighted<T>(rng: () => number, choices: readonly [number, () => T][]): T {
  const total = choices.reduce((sum, [weight]) => sum + weight, 0);
  let at = rng() * total;
  for (const [weight, make] of choices) {
    at -= weight;
    if (at < 0) return make();
  }
  return choices[choices.length - 1]![1]();
}
