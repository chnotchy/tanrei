// A face that arrives for the labels of a host's actions — a popover's, a dialog's, a side sheet's, a date-time picker's
// (src/primitives/actions.ts) — and the frames that draw it, each read in the frame that draws it.
//
// A host decides whether its actions are a row or a column by measuring them; a face that arrives for their labels
// changes their widths, and the decision with them. Whether the actions are a row or a column is to be drawn in the
// frame that first draws the labels in that face, never a frame after them. Firefox draws a face that finished loading
// in the next layout, and says so (`loadingdone`, `document.fonts.ready`) only after that frame; under the `fill`
// arrangement an action keeps its share of the row while its label outgrows it, so no box the host draws changes size
// for it but the label's own.
//
// The test: the face's file is held back (`lateLabelFace`), the host is mounted with its actions in a row in the face
// after it, the file is let go of, and every frame that changes anything the host draws is counted (`countDrawnFrames`,
// `drawnSince`) — one is the change drawn whole.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

/** A face whose file is held back until `release()`. */
export interface LateFace {
  /** Its family name. */
  family: string;
  /** The `@font-face` rule, in a `<style>`: a mount's `lead`. */
  lead: string;
  /** Resolves once its file is asked for. */
  askedFor: Promise<void>;
  /** Lets its file go. */
  release: () => void;
}

/**
 * The late face: the page's text face (Inter), drawn half as large again, its file held back until the test lets it go.
 * Until then text in it is drawn in the face after it (`font-display: swap`). `name` keeps one test's file apart.
 */
export async function lateLabelFace(page: Page, name: string): Promise<LateFace> {
  const family = 'Tanrei Late';
  const url = `http://${name}-faces.test/late.woff2`;
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../node_modules/@fontsource-variable/inter/files');
  const file = fs.readdirSync(dir).find((entry) => entry.includes('latin-wght-normal') && entry.endsWith('.woff2'))!;
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  let asked!: () => void;
  const askedFor = new Promise<void>((done) => (asked = done));
  await page.route(url, async (route) => {
    asked();
    await held;
    await route.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(dir, file)) });
  });
  const lead = `<style>@font-face { font-family: "${family}"; src: url(${url}) format("woff2"); size-adjust: 150%; font-display: swap; }</style>`;
  return { family, lead, askedFor, release };
}

/** What the page keeps of the frames it counted. */
interface Drawn {
  errors: string[];
  changed: number;
  last: string;
  selector: string;
}

/**
 * In the page: counts the frames that change anything `selector`'s element draws — the host and what its shadow root,
 * and each shadow root in it, holds — and the "ResizeObserver loop" errors raised. Called before the host is made, so
 * that an error its first frames raise is counted.
 *
 * Each frame is read as it draws it: in the report of a probe that each frame callback observes anew, so that every
 * frame reports it, by an observer made after the host's — a frame calls observers in the order they were made, so after
 * the host lays its parts out in its own report. The probe lies deeper than every box a host watches, so that it changes
 * nothing of what the frame reports to the host. Read in a task after the frame instead, a layout that the read itself
 * forced was counted as a frame: an engine draws a face that arrived in the next layout, which a script's read may force
 * before any frame and before the page's fonts say it loaded (Firefox, under load, now and then: the labels in the new
 * face and the actions still a row, which no frame drew).
 */
export const countDrawnFrames = (selector: string) => {
  const errors: string[] = [];
  window.addEventListener('error', (event) => {
    if (/ResizeObserver/.test(event.message)) errors.push(event.message);
  });
  const drawn: Drawn = { errors, changed: 0, last: '', selector };
  const signature = () => {
    const element = document.querySelector(selector);
    if (!element) return '';
    const boxes: Element[] = [element];
    const add = (from: Element | ShadowRoot) => {
      for (const box of from.querySelectorAll('*')) {
        boxes.push(box);
        if (box.shadowRoot) add(box.shadowRoot);
      }
    };
    add(element);
    if (element.shadowRoot) add(element.shadowRoot);
    return boxes
      .map((box) => {
        const { x, y, width, height } = box.getBoundingClientRect();
        return [x, y, width, height].map((n) => Math.round(n * 10)).join(',');
      })
      .join(';');
  };
  let probe: HTMLElement = document.body;
  for (let i = 0; i < 64; i++) {
    const box = document.createElement('div');
    box.style.cssText = 'position: absolute; inset-block-start: 0; inset-inline-start: 0; inline-size: 1px; block-size: 1px; visibility: hidden';
    probe.append(box);
    probe = box;
  }
  let frames: ResizeObserver | null = null;
  const sample = () => {
    const now = signature();
    if (now !== drawn.last) drawn.changed++;
    drawn.last = now;
  };
  const observe = () => {
    // Made in the first frame callback after the task that made the host, as a host makes its own observer in its
    // first update or the first frame after it: until then, nothing is counted.
    if (!frames && !document.querySelector(selector)) {
      requestAnimationFrame(observe);
      return;
    }
    frames ??= new ResizeObserver(sample);
    frames.unobserve(probe);
    frames.observe(probe);
    requestAnimationFrame(observe);
  };
  requestAnimationFrame(observe);
  (window as unknown as { drawn: Drawn }).drawn = drawn;
};

/**
 * In the page, after eight frames: whether the actions (`actions`, in the host's shadow root) are a column, the width of
 * `container` (in its shadow root), and the frames that changed what the host draws since the last call.
 */
export const drawnSince = async ({ actions, container }: { actions: string; container: string }) => {
  const drawn = (window as unknown as { drawn: Drawn }).drawn;
  for (let i = 0; i < 8; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
  const root = document.querySelector(drawn.selector)!.shadowRoot!;
  const frames = drawn.changed;
  drawn.changed = 0;
  return { stacked: root.querySelector(actions)!.classList.contains('stacked'), width: Math.round(root.querySelector(container)!.getBoundingClientRect().width), frames };
};

/** The "ResizeObserver loop" errors the page raised since `countDrawnFrames`. */
export const drawnErrors = (page: Page) => page.evaluate(() => (window as unknown as { drawn: Drawn }).drawn.errors);
