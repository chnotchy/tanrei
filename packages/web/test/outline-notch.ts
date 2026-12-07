import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

/** Labels of several lengths: across the widths each is about as wide as its room, on one line and wrapped onto two. */
export const NOTCH_LABELS = ['The country your invoices are addressed to', 'Where should we send the parcel when it ships', 'Billing region used for tax purposes only', 'Country of residence'] as const;

/** The widths of the sweep, in px: a step that is no simple fraction of a pixel, so that the sweep meets many roundings. */
export const NOTCH_WIDTHS: readonly number[] = Array.from({ length: 45 }, (_, i) => 150 + i * 4.73);

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const namespace: string = JSON.parse(fs.readFileSync(path.join(repo, 'tanrei.config.json'), 'utf8')).namespace;

/**
 * The shipped systems: the default (named like the namespace, mounted as no system) and every preset — each layer in
 * tokens/systems/ but the root, the one layer without `extends`, which ships no system (the rule src/systems.test.ts
 * finds the presets by). Their corners differ in radius and in smoothing, which scales the radius drawn, and the
 * corner as drawn is what the gap and the label start after.
 */
const SHIPPED: readonly (string | undefined)[] = fs
  .readdirSync(path.join(repo, 'tokens/systems'))
  .filter((f) => f.endsWith('.system.json'))
  .map((f) => ({ id: f.replace('.system.json', ''), layer: JSON.parse(fs.readFileSync(path.join(repo, 'tokens/systems', f), 'utf8')) as { extends?: unknown } }))
  .filter(({ id, layer }) => id === namespace || layer.extends)
  .map(({ id }) => (id === namespace ? undefined : id));

/** The systems and directions a sweep runs in, one test each: every shipped system, left to right and right to left. */
export const NOTCH_CASES: readonly { system?: string; direction?: 'rtl'; name: string }[] = SHIPPED.flatMap((system) => [
  { system, name: system ?? namespace },
  { system, direction: 'rtl' as const, name: `${system ?? namespace}, right to left` },
]);

/** What a sweep of widths saw: how many floated labels it measured, and every one the outline crossed or whose corner it ate. */
export interface NotchSweep {
  /** The fields measured, one per field and width. */
  measured: number;
  /** How many of them had a wrapped label whose line on the top edge is within twice notch-padding of the label's room — where the outline used to cross it. */
  nearCap: number;
  /** One line per field and width where the outline's gap does not hold the label's line on the top edge, or eats a corner. */
  failures: string[];
}

/**
 * The outline's gap of an outlined field with a floated label (TXI-13, SEL-15, CMB-8), across a sweep of widths: at
 * each width, every field of `tag` on the page is laid out at that width (and at a fraction of a pixel's offset of its
 * own, so that the sweep meets every rounding), and once what it draws stands still the label's line on the outline's
 * top edge — its last line, wrapped or not — is read from its text, and the gap in the outline (`.outline-notch`)
 * around it. The gap holds that line with notch-padding to spare on each side, and the outline's start and end pieces
 * each keep at least their corner's radius, so that neither the line nor a corner is drawn over the label: a corner as
 * drawn wider than the padding less notch-padding (a preset's larger one, or one that smoothing scales) moves the
 * label's start past it, never the corner under the label.
 *
 * A label that fits nowhere near its room says nothing here: it is a label whose line on the edge is about as wide as
 * the room it is given that the outline used to cross, by up to notch-padding, so the sweep counts the wrapped ones
 * (`nearCap`), and the test holds that it met some. `label` selects the floated label in the field's shadow root.
 */
export const notchAcrossWidths = (page: Page, { tag, label, widths = NOTCH_WIDTHS }: { tag: string; label: string; widths?: readonly number[] }): Promise<NotchSweep> =>
  page.evaluate(
    async ({ tag, label, widths }) => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const hosts = Array.from(document.querySelectorAll<HTMLElement>(tag));
      const out = { measured: 0, nearCap: 0, failures: [] as string[] };
      // Each field's drawn label line on the top edge and the gap around it, in the field's own direction.
      const read = (host: HTMLElement) => {
        const root = host.shadowRoot!;
        const floating = root.querySelector<HTMLElement>(label)!;
        const notch = root.querySelector<HTMLElement>('.outline-notch')!;
        const start = root.querySelector<HTMLElement>('.outline-start')!;
        const end = root.querySelector<HTMLElement>('.outline-end')!;
        const gap = notch.getBoundingClientRect();
        // The box the outline and the label are both laid out in: the container's padding box (the outline is inset 0
        // in it, and it is the label's containing block).
        const box = start.closest<HTMLElement>('[data-tanrei-shape]')!;
        const boxRect = box.getBoundingClientRect();
        const boxBorder = Number.parseFloat(getComputedStyle(box).borderInlineStartWidth);
        const edge = gap.top + Number.parseFloat(getComputedStyle(end, '::before').borderTopWidth) / 2;
        const range = document.createRange();
        range.selectNodeContents(floating);
        const onEdge = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.top <= edge && r.bottom >= edge);
        const rtl = getComputedStyle(host).direction === 'rtl';
        return {
          rtl,
          text: floating.textContent ?? '',
          lines: onEdge.length,
          // The line's start and end and the gap's, as lengths from the field's start edge.
          lineStart: onEdge.length ? (rtl ? -Math.max(...onEdge.map((r) => r.right)) : Math.min(...onEdge.map((r) => r.left))) : Number.NaN,
          gapStart: rtl ? -gap.right : gap.left,
          boxStart: (rtl ? -boxRect.right : boxRect.left) + boxBorder,
          lineEnd: onEdge.length ? (rtl ? -Math.min(...onEdge.map((r) => r.left)) : Math.max(...onEdge.map((r) => r.right))) : Number.NaN,
          gapEnd: rtl ? -gap.left : gap.right,
          wraps: !!root.querySelector('.field[data-label-wraps]'),
          // A wrapped label's box is as wide as the room it is given.
          room: floating.getBoundingClientRect().width,
          lineWidth: onEdge.length ? Math.max(...onEdge.map((r) => r.right)) - Math.min(...onEdge.map((r) => r.left)) : 0,
          padding: Number.parseFloat(getComputedStyle(root.querySelector('.notch-label')!).paddingInlineStart),
          gapWidth: gap.width,
          widest: root.querySelector<HTMLElement>('.field')!.style.getPropertyValue('--_float-widest'),
          startWidth: start.getBoundingClientRect().width,
          startRadius: Number.parseFloat(getComputedStyle(start).borderStartStartRadius),
          endWidth: end.getBoundingClientRect().width,
          endRadius: Number.parseFloat(getComputedStyle(end).borderStartEndRadius),
        };
      };
      const snapshot = () => JSON.stringify(hosts.map(read));
      for (const [step, width] of widths.entries()) {
        hosts.forEach((host, i) => {
          host.style.setProperty('inline-size', `${width}px`);
          host.style.setProperty('margin-inline-start', `${((step * 7 + i * 3) % 50) + (i + step) / 97}px`);
        });
        // At rest: the element is told of the label's new lines in the frame after the write and gives them their
        // room in the read phase of the frame after that (src/primitives/field-trigger.ts), so a frame callback sees
        // the lines wrapped before their room is given for two frames in a row. Read once three frames have run and
        // two in a row then draw the same.
        let last = '';
        for (let frames = 0; frames < 30; frames++) {
          await frame();
          const now = snapshot();
          if (frames >= 3 && now === last) break;
          last = now;
        }
        hosts.forEach((host, i) => {
          const seen = read(host);
          out.measured++;
          const where = `${tag}#${i} "${seen.text}" at ${width}px${seen.rtl ? ' (rtl)' : ''}`;
          if (seen.lines === 0) {
            out.failures.push(`${where}: no line of the label on the top edge`);
            return;
          }
          if (seen.wraps && seen.lineWidth > seen.room - 2 * seen.padding) out.nearCap++;
          const detail = `line start ${seen.lineStart.toFixed(3)}, gap start ${seen.gapStart.toFixed(3)}, line end ${seen.lineEnd.toFixed(3)}, gap end ${seen.gapEnd.toFixed(3)}, notch-padding ${seen.padding}, line ${seen.lineWidth.toFixed(3)}, gap ${seen.gapWidth.toFixed(3)}, wraps ${seen.wraps}, widest ${seen.widest || '-'}`;
          // The outline never crosses the line: within a layout unit (a 64th of a pixel) of rounding, the line measured
          // from its glyphs and the gap from a box.
          const crossed = seen.lineEnd - seen.gapEnd;
          if (crossed > 1 / 64) out.failures.push(`${where}: the outline crosses the label's line by ${crossed.toFixed(3)}px (${detail})`);
          // And the gap leaves notch-padding after it, within a device pixel: WebKit draws an outline mirrored for
          // right to left (the text input's) snapped to device pixels, a quarter of a pixel and a layout unit from where
          // the label it mirrors is laid out.
          else if (seen.lineEnd + seen.padding - seen.gapEnd > 1 / devicePixelRatio) out.failures.push(`${where}: the gap leaves ${(seen.gapEnd - seen.lineEnd).toFixed(3)}px after the label's line, less than notch-padding (${detail})`);
          // At its start the same: the outline's start piece never reaches the line's first letters, and the gap opens
          // notch-padding before them, within a device pixel.
          const reached = seen.gapStart - seen.lineStart;
          if (reached > 1 / 64) out.failures.push(`${where}: the outline's start piece reaches over the label's line by ${reached.toFixed(3)}px (${detail})`);
          else if (seen.gapStart + seen.padding - seen.lineStart > 1 / devicePixelRatio) out.failures.push(`${where}: the gap opens ${(seen.lineStart - seen.gapStart).toFixed(3)}px before the label's line, less than notch-padding (${detail})`);
          // And, in layout units, the line starts no nearer the outline's start than its start corner as drawn and
          // notch-padding after it: the radius the start piece is drawn with (the container's corner times the scale
          // smoothing gives it, src/styles/shape.ts) and notch-padding, both as the component resolves them, against
          // the line's start in the box the outline and the label are laid out in. The bound is the layout unit, and
          // it is noise, not slack: an engine places a box in whole units (1/64 px in Blink and WebKit), and a corner
          // as drawn is often no whole number of them (cupertino's 10 px smoothed to 12.4 px), so a label laid out at
          // exactly the corner and notch-padding stands less than one unit short of it (16.390625 for 16.4); a shortfall
          // smaller than that cannot be laid out, and any whole unit of one is a label that starts too soon. It is
          // measured from the box, not from the outline's pieces: those are where the gap checks above read the gap,
          // and WebKit draws the text input's outline mirrored for right to left a quarter of a pixel less a layout
          // unit from that box (15/64 px nearer the label), which is why those allow a device pixel.
          const short = seen.startRadius + seen.padding - (seen.lineStart - seen.boxStart);
          if (short >= 1 / 64) out.failures.push(`${where}: the label's line starts ${(seen.lineStart - seen.boxStart).toFixed(6)}px into the outline, ${short.toFixed(6)}px short of its start corner as drawn (${seen.startRadius}px) and notch-padding (${detail})`);
          if (seen.startWidth < seen.startRadius - 0.05) out.failures.push(`${where}: the outline's start piece is ${seen.startWidth.toFixed(3)}px, under its corner radius ${seen.startRadius}`);
          if (seen.endWidth < seen.endRadius - 0.05) out.failures.push(`${where}: the outline's end piece is ${seen.endWidth.toFixed(3)}px, under its corner radius ${seen.endRadius}`);
        });
      }
      return out;
    },
    { tag, label, widths },
  );
