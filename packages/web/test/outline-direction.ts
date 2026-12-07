import { type Page, expect } from '@playwright/test';
import { type Probe, expectFirstFrameAtRest, sampleFrames } from './frames.js';
import { type Spec, fixtureHost } from './harness.js';
import { motionCount, motionEnded } from './motions.js';
import { rewrite } from './frame-asked.js';

/**
 * What an outlined field's outline draws, from its container's padding box: each side its pieces draw (`[x, width]`)
 * and each rounded corner (`[x, corner]`), left to right, as JSON; the gap's left and right edges; the box's width.
 * Positions are in layout units (1/64 px). The stage holds one field whose shadow root has `.outline` and
 * `.field > .container`.
 */
export const OUTLINE_DRAWN: Probe = (root) => {
  const host = Array.from(root.querySelectorAll('*')).find((el) => el.shadowRoot?.querySelector('.outline'));
  if (!host) return {};
  const shadow = host.shadowRoot!;
  const container = shadow.querySelector<HTMLElement>('.field > .container')!;
  const own = getComputedStyle(container);
  const box = container.getBoundingClientRect();
  const left = box.left + Number.parseFloat(own.borderLeftWidth);
  const at = (x: number) => Math.round((x - left) * 64) / 64;
  const sides: [number, string][] = [];
  const corners: [number, string][] = [];
  for (const piece of Array.from(shadow.querySelectorAll<HTMLElement>('.outline > span'))) {
    const b = piece.getBoundingClientRect();
    const drawn = getComputedStyle(piece, '::before');
    if (Number.parseFloat(drawn.borderLeftWidth) > 0) sides.push([at(b.left), drawn.borderLeftWidth]);
    if (Number.parseFloat(drawn.borderRightWidth) > 0) sides.push([at(b.right), drawn.borderRightWidth]);
    const radii: [string, string, number][] = [
      ['top-left', drawn.borderTopLeftRadius, b.left],
      ['bottom-left', drawn.borderBottomLeftRadius, b.left],
      ['top-right', drawn.borderTopRightRadius, b.right],
      ['bottom-right', drawn.borderBottomRightRadius, b.right],
    ];
    for (const [corner, radius, x] of radii) if (Number.parseFloat(radius) > 0) corners.push([at(x), corner]);
  }
  const byX = (a: [number, string], b: [number, string]) => a[0] - b[0] || a[1].localeCompare(b[1]);
  const gap = shadow.querySelector<HTMLElement>('.outline-notch')!.getBoundingClientRect();
  return {
    width: Math.round((box.width - Number.parseFloat(own.borderLeftWidth) - Number.parseFloat(own.borderRightWidth)) * 64) / 64,
    sides: JSON.stringify(sides.sort(byX)),
    corners: JSON.stringify(corners.sort(byX)),
    gapLeft: at(gap.left),
    gapRight: at(gap.right),
  };
};

/**
 * A change of the layout direction while an outlined field is shown (SEL-56, CMB-53, NMI-40, CLI-38) — set on the
 * fixture's stage, an ancestor that is not the root, to right-to-left and back — sampled frame by frame
 * (test/frames.ts): it starts no motion, in the frame of the change or in the frames after; the first frame it draws
 * is the one it comes to rest in; and at rest the outline draws one side at the container's left edge and one at its
 * right, its rounded corners there and nowhere between, with the floated label's gap on the side the label floats from.
 *
 * Laid out in the layout's direction, a piece's start and end sides are its left and right ones in one direction and
 * the other way round in the other: the change swapped the physical widths of its sides, which every engine
 * transitioned (`border-width`), so for the state duration the outline drew a side at each end of the gap and none at
 * the container's edges.
 */
export async function expectDirectionChangeStill(page: Page, spec: Spec, ids: { resting: string; floated: string }): Promise<void> {
  for (const [state, id] of Object.entries(ids)) {
    const host = fixtureHost(page, spec, id);
    const stage = page.locator(`[data-fixture="${id}"]`);
    for (const dir of ['rtl', 'ltr'] as const) {
      const what = `${id} (${state}) to ${dir}`;
      await motionEnded(host);
      expect(await motionCount(host), `${what}: nothing moves before the change`).toBe(0);
      const seen = await sampleFrames(stage, () => rewrite(stage, (el, d) => el.setAttribute('dir', d), dir), { probe: OUTLINE_DRAWN });
      expect(
        seen.motions.map((m) => `${m.on} ${m.name}`),
        `${what}: the change starts no motion`,
      ).toEqual([]);
      expectFirstFrameAtRest(seen);
      expect(await motionCount(host), `${what}: none after it`).toBe(0);
      const rest = seen.rest.probe as { width: number; sides: string; corners: string; gapLeft: number; gapRight: number };
      const sides = JSON.parse(rest.sides) as [number, string][];
      const corners = JSON.parse(rest.corners) as [number, string][];
      expect(sides.map(([, width]) => width), `${what}: a side at each end`).toHaveLength(2);
      expect(sides[0]![0], `${what}: the left side on the container's left edge`).toBeCloseTo(0, 1);
      expect(sides[1]![0], `${what}: the right side on the container's right edge`).toBeCloseTo(rest.width, 1);
      expect(corners.map(([, corner]) => corner), `${what}: the corners at the ends`).toEqual(['bottom-left', 'top-left', 'bottom-right', 'top-right']);
      expect(corners[0]![0]).toBeCloseTo(0, 1);
      expect(corners[3]![0]).toBeCloseTo(rest.width, 1);
      if (state === 'floated') {
        const centre = (rest.gapLeft + rest.gapRight) / 2;
        expect(rest.gapRight - rest.gapLeft, `${what}: the gap is open`).toBeGreaterThan(0);
        expect(dir === 'rtl' ? centre > rest.width / 2 : centre < rest.width / 2, `${what}: the gap on the side the label floats from`).toBe(true);
      } else expect(rest.gapRight - rest.gapLeft, `${what}: no gap while the label rests`).toBeCloseTo(0, 1);
    }
  }
}
