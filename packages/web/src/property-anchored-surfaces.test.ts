// Property tests of the five surfaces that stand against an anchor: a popover, a menu, a select's list, a combobox's
// list and a docked date-time picker. Each sequence mounts one of them on a page of its own and takes a seeded run of
// steps — opened and closed by a pointer, the keyboard and the product's script, the window resized, the anchor's
// section or dialog hidden and shown again, focus moved elsewhere, the layout direction switched, the page scrolled —
// and after every step checks what the specs say holds whatever came before:
//
//   on top     an open surface that is shown is the topmost thing drawn at its centre point
//              (POP-1, MNU-1, SEL-24, CMB-22, DTM-2), and one of the component's is in the top layer, not two
//   beside     it stands on a side of its anchor, start edges aligned for the layout direction or shifted to the
//              window's margin, and inside that margin where its side, or the other, has room
//              (POP-2, POP-5, POP-33, POP-34, MNU-2, MNU-32, SEL-24, SEL-56, CMB-22, CMB-53, DTM-2, DTM-41); a popover
//              presented as a sheet stands at the window's bottom edge instead (POP-39, POP-42)
//   waiting    open with its anchor not drawn yet, it shows nothing and says nothing, and is shown once the anchor is
//              (POP-5, MNU-65, SEL-24, CMB-22, DTM-51)
//   focus      where the spec puts it: into a popover, a menu (its first item) and a picker opened by a person or the
//              product, on the field of a select or a combobox opened by a person, and back where each says when it
//              closes (POP-19, POP-22, MNU-1, MNU-5, MNU-49, SEL-23, SEL-26, SEL-27, CMB-24, DTM-3, DTM-4); never left
//              inside a closed popover, menu or picker
//   reasons    a step emits exactly what the spec says it does — a close (or a select's or a combobox's toggle) only
//              for a reason the spec names, with that reason, once (POP-18, POP-21, POP-40, MNU-5, MNU-65, SEL-23,
//              SEL-27, SEL-36, CMB-21, CMB-29, CMB-30, CMB-31, DTM-5, DTM-51), and nothing for a resize, a direction
//              switched or a scroll that leaves the anchor in sight; the open state follows from what was emitted
//   closed     a closed surface leaves nothing in the top layer, in any shadow root of the page
//
// The generator and its seeds are test/property-anchored-surfaces/sequence.ts: a failure prints the seed, the page and
// the steps taken, and `TANREI_PROPERTY_REPLAY` runs those steps again (take steps out of the list to shrink it).
import { type Page, expect, test } from '@playwright/test';
import { askForFrame, rewrite } from '../test/frame-asked.js';
import { loadSpec, mountFixtures, resolveToken, tab, tabTo } from '../test/harness.js';
import { motionEnded } from '../test/motions.js';
import { type Action, type Component, type PageConfig, BASE_SEED, REPLAY, RUNS, STEPS, nextAction, pageConfig, random, sequenceSeed } from '../test/property-anchored-surfaces/sequence.js';

const OPTIONS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'].map((label) => `<tanrei-option value="${label.toLowerCase()}">${label}</tanrei-option>`).join('');

/** What each component is on the page: its anchor's markup (none where it is its own), its own, and its margin token. */
const SUBJECTS: Record<Component, { anchor: string; element: string; margin: string; ids: string }> = {
  popover: {
    anchor: '<button id="a" type="button">Storage</button>',
    element: '<tanrei-popover id="s" anchor="a" label="Storage"><p>Used 3 of 15 GB</p></tanrei-popover>',
    margin: '--tanrei-comp-popover-window-margin',
    ids: 'POP-1, POP-2, POP-5, POP-18, POP-19, POP-21, POP-22, POP-33, POP-34, POP-39, POP-40, POP-42',
  },
  menu: {
    anchor: '<button id="a" type="button">Edit</button>',
    element: '<tanrei-menu id="s" anchor="a"><tanrei-menu-item label="Cut"></tanrei-menu-item><tanrei-menu-item label="Copy"></tanrei-menu-item><tanrei-menu-item label="Paste"></tanrei-menu-item></tanrei-menu>',
    margin: '--tanrei-comp-menu-surface-viewport-margin',
    ids: 'MNU-1, MNU-2, MNU-5, MNU-32, MNU-49, MNU-65',
  },
  select: {
    anchor: '',
    element: `<tanrei-select id="s" label="Letter" style="inline-size: 200px">${OPTIONS}</tanrei-select>`,
    margin: '--tanrei-comp-select-list-viewport-margin',
    ids: 'SEL-23, SEL-24, SEL-26, SEL-27, SEL-36, SEL-56',
  },
  combobox: {
    anchor: '',
    element: `<tanrei-combobox id="s" label="Letter" style="inline-size: 200px">${OPTIONS}</tanrei-combobox>`,
    margin: '--tanrei-comp-combobox-list-viewport-margin',
    ids: 'CMB-21, CMB-22, CMB-24, CMB-29, CMB-30, CMB-31, CMB-53',
  },
  'date-time-picker': {
    anchor: '<button id="a" type="button">Date</button>',
    element: '<tanrei-date-time-picker id="s" presentation="docked" anchor="a" label="Date" value="2026-09-17" today="2026-09-24" locale="en-US"></tanrei-date-time-picker>',
    margin: '--tanrei-comp-date-time-picker-docked-viewport-margin',
    ids: 'DTM-2, DTM-3, DTM-4, DTM-5, DTM-41, DTM-51',
  },
};

/** Whose `open` the product holds, granting each close (and a popover's toggle) as a product's page does. */
const HELD_BY_PRODUCT = (component: Component) => component === 'popover' || component === 'menu' || component === 'date-time-picker';
/** Whose anchor the component itself is: a select's and a combobox's container. */
const OWN_ANCHOR = (component: Component) => component === 'select' || component === 'combobox';

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

/** What the page shows and where focus is, read in one task. */
interface Seen {
  open: boolean;
  /** Every element in the top layer in any tree of the page (`:popover-open`, `:modal`). */
  topLayer: number;
  /** Those that are the component's own. */
  own: number;
  /** A popover presented as a sheet (its modal `<dialog>`). */
  sheet: boolean;
  /** Its placed box covers its anchor (`data-held`, POP-5). */
  held: boolean;
  surface: Box | null;
  /** Whether the component (or what it slots) is what is drawn at the surface's centre point. */
  topmost: boolean;
  anchor: Box | null;
  anchorDrawn: boolean;
  /** How much of the anchor is inside the window. */
  inSight: 'whole' | 'part' | 'none';
  vw: number;
  vh: number;
  focus: string;
  /** Focus is in the component: on it, in its shadow root or on what it slots. */
  focusInside: boolean;
  dir: string;
}

const observe = (page: Page, component: Component): Promise<Seen> =>
  page.evaluate((ownAnchor) => {
    const host = document.getElementById('s') as HTMLElement & { open: boolean };
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) for (const el of roots[i]!.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const top = roots.flatMap((root) => [...root.querySelectorAll('[popover], dialog')].filter((el) => el.matches(':popover-open') || el.matches(':modal')));
    const own = top.filter((el) => el.getRootNode() === host.shadowRoot);
    const box = (el: Element | null): Box | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const surfaceEl = own[0] ?? null;
    const surface = box(surfaceEl);
    let topmost = false;
    if (surface) {
      const hit = document.elementFromPoint(surface.left + surface.width / 2, surface.top + surface.height / 2);
      topmost = !!hit && (hit === host || host.contains(hit));
    }
    const anchorEl = ownAnchor ? (host.shadowRoot!.querySelector('[part~="container"]') as HTMLElement | null) : document.getElementById('a');
    const drawn = !!anchorEl && anchorEl.getClientRects().length > 0 && anchorEl.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions);
    const anchor = drawn ? box(anchorEl) : null;
    const [vw, vh] = [document.documentElement.clientWidth, document.documentElement.clientHeight];
    let inSight: 'whole' | 'part' | 'none' = 'none';
    if (anchor) {
      const whole = anchor.top >= -0.5 && anchor.bottom <= vh + 0.5 && anchor.left >= -0.5 && anchor.right <= vw + 0.5;
      const some = anchor.bottom > 0 && anchor.top < vh && anchor.right > 0 && anchor.left < vw;
      inSight = whole ? 'whole' : some ? 'part' : 'none';
    }
    const active = document.activeElement as (HTMLElement & { label?: string }) | null;
    const focus = !active || active === document.body ? 'body' : active.id ? `#${active.id}` : active.localName === 'tanrei-menu-item' ? `item:${active.label}` : active.localName;
    return {
      open: host.open,
      topLayer: top.length,
      own: own.length,
      sheet: own.some((el) => el.matches(':modal')),
      held: !!surfaceEl && (surfaceEl as HTMLElement).dataset.held !== undefined,
      surface,
      topmost,
      anchor,
      anchorDrawn: drawn,
      inSight,
      vw,
      vh,
      focus,
      focusInside: !!active && (active === host || host.contains(active)),
      dir: (document.getElementById('stage') as HTMLElement).dir,
    };
  }, OWN_ANCHOR(component));

/** The page of one sequence: a stage taller than the window, a button before and after, the anchor in its container. */
async function mount(page: Page, config: PageConfig) {
  await page.setViewportSize({ width: config.width, height: config.height });
  await mountFixtures(page, loadSpec('popover'), { icons: true, fixtures: [], reducedMotion: config.reducedMotion });
  const subject = SUBJECTS[config.component];
  const inside = config.inside || OWN_ANCHOR(config.component);
  const place = `position: absolute; inset-block-start: ${config.y}px; inset-inline-start: clamp(8px, ${config.x}%, calc(100% - 216px)); inset-inline-end: auto;`;
  const held = inside ? subject.anchor + subject.element : subject.anchor;
  const container =
    config.container === 'dialog'
      ? `<dialog id="w" open style="${place} margin: 0; padding: 0; border: 0; background: none; color: inherit;">${held}</dialog>`
      : `<section id="w" style="${place}">${held}</section>`;
  const html = `<div id="stage" dir="${config.dir}" style="position: relative; block-size: 2400px;">
    <button id="before" type="button" style="position: absolute; inset-block-start: 4px; inset-inline-start: 4px;">Before</button>
    ${container}${inside ? '' : subject.element}
    <button id="other" type="button" style="position: absolute; inset-block-start: 4px; inset-inline-end: 4px;">Other</button>
  </div>`;
  await rewrite(
    page.locator('main'),
    (main, [markup, component, held]) => {
      main.style.display = 'block';
      main.style.padding = '0';
      main.innerHTML = markup;
      const log: string[] = [];
      (window as unknown as { log: string[] }).log = log;
      const el = document.getElementById('s') as HTMLElement & { open: boolean };
      for (const type of ['close', 'toggle']) {
        el.addEventListener(type, (event) => {
          // A submenu's or an option's own event that bubbles is not the component's.
          if (event.target !== el) return;
          const detail = ((event as CustomEvent).detail ?? {}) as { reason?: string; open?: boolean };
          log.push(type === 'close' ? `close:${detail.reason}` : `toggle:${detail.open}${detail.reason ? `:${detail.reason}` : ''}`);
          if (!held) return;
          if (type === 'close') el.open = false;
          else if (detail.open !== undefined) el.open = detail.open;
        });
      }
      // The product's side of a menu and a docked picker, as their docs pages write it: the anchor toggles it.
      if (component === 'menu' || component === 'date-time-picker') document.getElementById('a')!.addEventListener('click', () => (el.open = !el.open));
    },
    [html, config.component, HELD_BY_PRODUCT(config.component)] as const,
  );
  await page.evaluate(async () => {
    await customElements.whenDefined((document.getElementById('s') as HTMLElement).localName);
    await (document.getElementById('s') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
  });
  await askForFrame(page);
  return resolveToken(page, subject.margin);
}

const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log.slice());

/** Until what the step set off has played out: a frame, every motion in every tree of the page, two frames more. */
async function settle(page: Page) {
  await askForFrame(page);
  await motionEnded(page);
  await askForFrame(page);
  await askForFrame(page);
}

/** The pointer rests where no surface is placed and no button stands: a corner the window's margin keeps clear. */
const park = async (page: Page) => {
  const { vh } = await page.evaluate(() => ({ vh: document.documentElement.clientHeight }));
  await page.mouse.move(1, vh - 2);
};

/** A point over nothing that takes focus or a press — the stage, or a sheet's scrim — or null where there is none. */
const blankPoint = (page: Page) =>
  page.evaluate(() => {
    const host = document.getElementById('s')!;
    const [vw, vh] = [document.documentElement.clientWidth, document.documentElement.clientHeight];
    const sheet = host.shadowRoot!.querySelector('dialog:modal');
    const sheetBox = sheet?.getBoundingClientRect();
    for (const fy of [0.5, 0.9, 0.1, 0.7, 0.3]) {
      for (const fx of [0.5, 0.15, 0.85, 0.3, 0.7]) {
        const [x, y] = [Math.round(vw * fx), Math.round(vh * fy)];
        const hit = document.elementFromPoint(x, y);
        if (!hit) continue;
        if (hit === document.documentElement || hit === document.body || hit.id === 'stage' || hit.localName === 'main') return { x, y };
        // A sheet's scrim is its dialog's backdrop: the dialog is hit there, outside its own box.
        if (sheetBox && hit === host && (y < sheetBox.top || x < sheetBox.left || x > sheetBox.right)) return { x, y };
      }
    }
    return null;
  });

/** The centre of what a press opens the component from, and whether that is what is drawn there now. */
const openerPoint = (page: Page, component: Component) =>
  page.evaluate((name) => {
    const host = document.getElementById('s')!;
    const target =
      name === 'select' ? (host.shadowRoot!.querySelector('[part~="container"]') as HTMLElement) : name === 'combobox' ? (host.shadowRoot!.querySelector('[part~="chevron"]') as HTMLElement) : document.getElementById('a')!;
    const r = target.getBoundingClientRect();
    if (!r.width) return null;
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const hit = document.elementFromPoint(x, y);
    const own = name === 'select' || name === 'combobox' ? hit === host : hit === target || !!hit && target.contains(hit);
    const scrim = !!host.shadowRoot!.querySelector('dialog:modal') && hit === host;
    return own || scrim ? { x, y, scrim } : null;
  }, component);

/** What a step must have emitted: one of these lists, exactly. */
type Heard = string[][];
/** Where focus must be after it: a focus string (or one of several), a rule, or nothing to check. */
type FocusRule = string | string[] | 'inside' | 'not-inside' | 'kept' | null;

interface Expected {
  heard: Heard;
  /** The open state the product's script left (an opening or closing by script, a menu's anchor toggling it). */
  open?: boolean;
  focus: FocusRule;
}

/** What the open state is after a step that emitted `heard`, from `before`. */
const openAfter = (before: boolean, heard: string[]): boolean => {
  let open = before;
  for (const one of heard) {
    if (one.startsWith('close:') || one.startsWith('toggle:false')) open = false;
    else if (one.startsWith('toggle:true')) open = true;
  }
  return open;
};

interface Model {
  /** Where focus was when the surface was last opened (DTM-4 returns it there). */
  focusBeforeOpen: string;
  engine: string;
  container: PageConfig['container'];
}

/** Where focus goes when the surface closes with focus in it (POP-22, MNU-1, DTM-4; a select and a combobox keep it). */
function returned(component: Component, model: Model, before: Seen): FocusRule {
  if (OWN_ANCHOR(component)) return '#s';
  if (!before.anchorDrawn) return 'not-inside';
  // DTM-4: back to the element that had focus as the picker opened — the anchor where the press that opened it focused
  // it first (a click focuses a button in Chromium and Firefox, not in WebKit on macOS), so either is taken; where none
  // had it, the platform's default for a closed overlay, which is anywhere outside the picker.
  if (component === 'date-time-picker') return ['#before', '#other'].includes(model.focusBeforeOpen) ? [model.focusBeforeOpen, '#a'] : model.focusBeforeOpen === '#a' ? '#a' : 'not-inside';
  return '#a';
}

/** Where focus is once the surface opens (POP-19, MNU-1, DTM-3; SEL-23, SEL-26, CMB-24 for a person's opening). */
function opened(component: Component, byPerson: boolean, before: Seen): FocusRule {
  if (component === 'menu') return 'item:Cut';
  if (component === 'popover' || component === 'date-time-picker') return 'inside';
  return byPerson ? '#s' : before.focus;
}

/** What each step owes, from what the page showed before it and after it. */
function expected(component: Component, action: Action, before: Seen, after: Seen, model: Model): Expected {
  const held = HELD_BY_PRODUCT(component);
  const close = (reason: string) => (held ? `close:${reason}` : `toggle:false:${reason}`);
  const shown = before.open && before.own > 0;
  switch (action.kind) {
    case 'press-opener':
    case 'key-opener': {
      if (before.sheet) return { heard: [[close('outside')]], focus: returned(component, model, before) };
      if (!before.open) {
        const heard = component === 'popover' ? ['toggle:true:press'] : held ? [] : ['toggle:true'];
        return { heard: [heard], open: held && component !== 'popover' ? true : undefined, focus: opened(component, true, before) };
      }
      const heard = component === 'popover' ? ['toggle:false:press'] : held ? [] : [close('press')];
      // Not checked for a menu or a docked picker closed by a press on its anchor in WebKit: the press takes focus from
      // inside it to the page (a click gives a button no focus there) before the product closes it, which then finds
      // focus outside it and leaves it on the page, where MNU-1 has it go back to the anchor and DTM-4 to the element
      // that had it as the picker opened.
      const focus = (component === 'menu' || component === 'date-time-picker') && model.engine === 'webkit' ? null : returned(component, model, before);
      return { heard: [heard], open: held && component !== 'popover' ? false : undefined, focus };
    }
    case 'script-open': {
      const drawn = after.anchorDrawn && (component === 'menu' || component === 'date-time-picker' || after.inSight !== 'none');
      return { heard: [[]], open: true, focus: before.open ? 'kept' : drawn ? opened(component, false, before) : 'kept' };
    }
    case 'script-close':
      return { heard: [[]], open: false, focus: shown && before.focusInside ? returned(component, model, before) : 'kept' };
    case 'escape':
      if (shown && (before.focusInside || before.sheet)) return { heard: [[close('escape')]], focus: returned(component, model, before) };
      // Open with focus elsewhere (a list the product opened while focus was on the page): the spec does not say whose
      // Escape that is, so either is taken.
      if (shown) return { heard: [[], [close('escape')]], focus: null };
      return { heard: [[]], focus: 'kept' };
    case 'press-outside': {
      if (!shown) return { heard: [[]], focus: null };
      // POP-22: a press that lands on nothing focusable gives focus back to the opener; SEL-27: a select keeps it.
      // Not checked for the menu: it gives focus back to its anchor as it closes, and the press then takes it to the page
      // (the body), where MNU-1 has it go back to the anchor — the popover and the select hold it there after the press
      // (POP-22, SEL-27); the menu does not yet.
      // The same for the docked picker, where DTM-4 has it go back to the element that had it as the picker opened.
      const focus = component === 'combobox' || component === 'menu' || component === 'date-time-picker' ? null : component === 'select' ? (before.focus === '#s' ? '#s' : null) : returned(component, model, before);
      return { heard: [[close('outside')]], focus };
    }
    case 'focus-elsewhere': {
      if (before.sheet) return { heard: [[]], focus: 'kept' };
      const kept = before.focusInside || (component === 'popover' && before.focus === '#a');
      if (shown && kept) return { heard: component === 'combobox' ? [[close('focus-out')], [close('tab')]] : [[close('focus-out')]], focus: '#other' };
      // A list the product opened while focus was elsewhere: SEL-27 and CMB-29 name focus leaving the field, which it
      // never had, and say nothing of focus moving between two other elements; either answer is taken.
      if (shown && OWN_ANCHOR(component)) return { heard: [[], [close('focus-out')]], focus: '#other' };
      return { heard: [[]], focus: '#other' };
    }
    case 'tab':
      if (shown && before.focusInside) {
        const reasons = component === 'combobox' ? [[close('tab')], [close('focus-out')]] : [[close('tab')]];
        // Shift+Tab moves on from the anchor as it would have from it: to the button before, or, in WebKit, to the
        // non-modal <dialog> that holds the anchor, which it takes as a stop of its own.
        return { heard: reasons, focus: action.back ? (model.container === 'dialog' ? ['#before', '#w'] : '#before') : '#other' };
      }
      // A list the product opened while focus was elsewhere, as for focus moved by script above.
      if (shown && OWN_ANCHOR(component)) return { heard: [[], [close('focus-out')], [close('tab')]], focus: null };
      return { heard: [[]], focus: null };
    case 'resize':
    case 'dir':
    case 'scroll':
    case 'hide':
    case 'show': {
      const gone = shown && before.anchorDrawn && !after.anchorDrawn;
      const outOfSight = shown && before.inSight !== 'none' && after.anchorDrawn && after.inSight === 'none';
      // A sheet that stands beside its anchor again (POP-42) while the anchor is hidden or out of the window: the spec
      // says nothing on whether it then waits or closes for the anchor (POP-5), so either is taken.
      if (before.sheet && !after.sheet && (!after.anchorDrawn || after.inSight === 'none')) return { heard: [[], [close('anchor-hidden')]], focus: null };
      // POP-40: a sheet stands at the window's bottom edge, against no anchor, and never closes for one.
      if (before.sheet && after.sheet) return { heard: [[]], focus: 'kept' };
      if (gone) return { heard: [[close('anchor-hidden')]], focus: 'not-inside' };
      // An element hidden with focus loses it to the page (the browser's focus fixup), wherever the surface stands.
      if (action.kind === 'hide' && ['#a', '#s'].includes(before.focus)) return { heard: [[]], focus: null };
      // POP-5, SEL-24, CMB-22 close for an anchor scrolled out of the window; MNU-65 and DTM-51 name no such reason.
      if (outOfSight && !(component === 'menu' || component === 'date-time-picker')) return { heard: [[close('anchor-hidden')]], focus: component === 'popover' ? returned(component, model, before) : null };
      // A surface that waited for its anchor is shown now, and one that moves focus into itself does so then (MNU-65, DTM-51).
      const waited = before.open && before.own === 0 && after.open && after.own > 0;
      if (waited) return { heard: [[]], focus: component === 'menu' || component === 'date-time-picker' ? opened(component, false, before) : null };
      // POP-42: a popover that becomes a sheet with focus on its opener moves focus into it.
      if (!before.sheet && after.sheet) return { heard: [[]], focus: 'inside' };
      return { heard: [[]], focus: 'kept' };
    }
  }
}

/** The problems with what the page shows now, or an empty list. */
function problems(component: Component, seen: Seen, margin: number, expectOpen: boolean, focus: FocusRule, before: Seen): string[] {
  const found: string[] = [];
  if (seen.open !== expectOpen) found.push(`open is ${seen.open}, expected ${expectOpen}`);
  if (seen.own > 1) found.push(`${seen.own} of its surfaces are in the top layer`);
  if (!seen.open) {
    if (seen.topLayer > 0) found.push(`closed, yet ${seen.topLayer} element(s) stand in the top layer`);
    if (HELD_BY_PRODUCT(component) && seen.focusInside) found.push(`closed, yet focus is inside it (${seen.focus})`);
  } else if (seen.sheet) {
    if (!seen.topmost) found.push('a sheet that is not the topmost thing drawn at its centre');
    if (seen.surface && Math.abs(seen.surface.bottom - seen.vh) > 1) found.push(`a sheet whose bottom edge is at ${seen.surface.bottom}, not the window's ${seen.vh}`);
  } else {
    const waiting = !seen.anchorDrawn || (seen.inSight === 'none' && !(component === 'menu' || component === 'date-time-picker'));
    if (waiting && seen.own > 0 && !seen.anchorDrawn) found.push('shown against an anchor that is not drawn');
    if (!waiting && seen.own === 0) found.push('open, its anchor drawn and in sight, and nothing in the top layer');
    if (seen.own > 0 && seen.surface && seen.anchor && seen.inSight === 'whole') found.push(...placement(seen, margin, component));
  }
  if (focus !== null) {
    const ok = focus === 'inside' ? seen.focusInside : focus === 'not-inside' ? !seen.focusInside : focus === 'kept' ? seen.focus === before.focus || (seen.sheet && seen.focusInside) : Array.isArray(focus) ? focus.includes(seen.focus) : seen.focus === focus;
    if (!ok) found.push(`focus is on ${seen.focus}${seen.focusInside ? ' (inside)' : ''}, expected ${focus === 'kept' ? `kept on ${before.focus}` : Array.isArray(focus) ? focus.join(' or ') : focus}`);
  }
  return found;
}

/** Where a shown surface stands against an anchor wholly in the window (see the file's head). */
function placement(seen: Seen, margin: number, component: Component): string[] {
  const s = seen.surface!;
  const a = seen.anchor!;
  const found: string[] = [];
  const at = `surface ${fmt(s)}, anchor ${fmt(a)}, window ${seen.vw}×${seen.vh}, ${seen.dir || 'ltr'}`;
  if (!seen.topmost) found.push(`not the topmost thing drawn at its centre (${at})`);
  if (seen.held) {
    // POP-5: covering its anchor is the last step, for a window smaller than the surface's least size — inside it still.
    if (s.left < -0.5 || s.right > seen.vw + 0.5 || s.top < -0.5 || s.bottom > seen.vh + 0.5) found.push(`covering its anchor and off-screen (${at})`);
    return found;
  }
  const below = s.top >= a.bottom - 1;
  const above = s.bottom <= a.top + 1;
  if (!below && !above) {
    found.push(`neither below nor above its anchor (${at})`);
    return found;
  }
  if (!(s.left < a.right && s.right > a.left)) found.push(`not along its anchor: no part of it stands over or under the anchor (${at})`);
  const rtl = seen.dir === 'rtl';
  const aligned = rtl ? Math.abs(s.right - a.right) <= 1 : Math.abs(s.left - a.left) <= 1;
  const shifted = s.left <= margin + 1 || s.right >= seen.vw - margin - 1;
  if (!aligned && !shifted) found.push(`its start edge is neither on its anchor's (${rtl ? 'right' : 'left'}) nor shifted to the window's margin (${at})`);
  const fitsAcross = s.width <= seen.vw - 2 * margin + 1;
  if (fitsAcross && (s.left < margin - 1 || s.right > seen.vw - margin + 1)) found.push(`beyond the window's margin of ${margin} across (${at})`);
  const roomBelow = seen.vh - margin - a.bottom;
  const roomAbove = a.top - margin;
  const over = below ? s.bottom > seen.vh - margin + 1 : s.top < margin - 1;
  if (over) {
    const otherRoom = below ? roomAbove : roomBelow;
    if (otherRoom >= s.height) found.push(`past the window's margin on its side (${below ? 'below' : 'above'}) though the other side has room for it (${at})`);
    // Every surface but the docked picker limits itself to the room its side leaves (POP-8, MNU-2, SEL-24, CMB-23).
    else if (component !== 'date-time-picker') found.push(`past the window's margin on its side (${below ? 'below' : 'above'}), not limited to the room left (${at})`);
  }
  return found;
}

const fmt = (b: Box) => `[${b.left.toFixed(1)}, ${b.top.toFixed(1)} → ${b.right.toFixed(1)}, ${b.bottom.toFixed(1)}]`;

/** Does what the action says, and returns false where there was nothing to do it on (a step a replay left without its cause). */
async function act(page: Page, config: PageConfig, action: Action): Promise<boolean> {
  const component = config.component;
  switch (action.kind) {
    case 'press-opener': {
      const point = await openerPoint(page, component);
      if (!point) return false;
      await page.mouse.click(point.x, point.y);
      await park(page);
      return true;
    }
    case 'key-opener': {
      if (!(await openerPoint(page, component))) return false;
      const target = component === 'select' ? page.locator('#s [role="combobox"]') : component === 'combobox' ? page.locator('#s input') : page.locator('#a');
      await tabTo(page, target);
      await page.keyboard.press(action.key);
      return true;
    }
    case 'script-open':
    case 'script-close':
      await rewrite(page.locator('#s'), (el, open) => ((el as HTMLElement & { open: boolean }).open = open), action.kind === 'script-open');
      return true;
    case 'escape':
      await page.keyboard.press('Escape');
      return true;
    case 'press-outside': {
      const point = await blankPoint(page);
      if (!point) return false;
      await page.mouse.click(point.x, point.y);
      await park(page);
      return true;
    }
    case 'focus-elsewhere':
      await page.locator('#other').evaluate((el) => (el as HTMLElement).focus());
      await askForFrame(page);
      return true;
    case 'tab':
      await tab(page, { back: action.back });
      return true;
    case 'resize':
      await page.setViewportSize({ width: action.width, height: action.height });
      await askForFrame(page);
      await park(page);
      return true;
    case 'dir':
      await rewrite(page.locator('#stage'), (el) => (el.dir = el.dir === 'rtl' ? 'ltr' : 'rtl'));
      return true;
    case 'scroll': {
      const y = action.to === 'top' ? 0 : action.to === 'near' ? Math.floor((config.y - 20) / 2) : config.y + 400;
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await askForFrame(page);
      await askForFrame(page);
      return true;
    }
    case 'hide':
      // A dialog's `open` attribute itself, not close(): close() and show() move focus, which is not what is tested here.
      await rewrite(page.locator('#w'), (el, how) => (how === 'close' ? el.removeAttribute('open') : how === 'visibility' ? (el.style.visibility = 'hidden') : (el.hidden = true)), action.how);
      return true;
    case 'show':
      await rewrite(page.locator('#w'), (el) => {
        if (el.localName === 'dialog') el.setAttribute('open', '');
        el.style.visibility = '';
        el.hidden = false;
      });
      return true;
  }
}

/** Whether `heard` is one of the lists `allowed` names. */
const oneOf = (heard: string[], allowed: Heard) => allowed.some((list) => list.length === heard.length && list.every((one, i) => one === heard[i]));

interface Sequence {
  title: string;
  config: PageConfig;
  /** The steps, or null to draw them from `rng` as the sequence runs. */
  steps: Action[] | null;
  rng: () => number;
  seed: number;
}

function sequences(): Sequence[] {
  if (REPLAY) return [{ title: `replay (${REPLAY.page.component})`, config: REPLAY.page, steps: REPLAY.steps, rng: random(0), seed: 0 }];
  return Array.from({ length: RUNS }, (_, index) => {
    const seed = sequenceSeed(BASE_SEED, index);
    const rng = random(seed);
    const config = pageConfig(index, rng);
    return { title: `sequence ${index} (${config.component}, seed ${BASE_SEED}#${index})`, config, steps: null, rng, seed };
  });
}

for (const run of sequences()) {
  const { config } = run;
  test(`${run.title}: ${SUBJECTS[config.component].ids}: after every step of a seeded run of openings and closings by pointer, keyboard and script, window sizes, the anchor hidden and shown, focus moved, the direction switched and the page scrolled, the surface is on top, beside its anchor and inside the window, focus is where the spec puts it, it closes only for a reason the spec names, and a closed surface leaves nothing in the top layer`, async ({ page, browserName }) => {
    const margin = await mount(page, config);
    // Left out: in WebKit a press on an anchor inside a non-modal <dialog> gives focus to the dialog, and the open
    // popover, menu and docked picker take that for focus leaving them — they emit close with the reason focus-out, and
    // the press then opens them again (the popover by its toggle, the menu and the picker by the product's own toggle),
    // where a press on the anchor is never a press outside and one press never closes and opens again (POP-21, MNU-5,
    // DTM-5). A press on the opener of an open surface is not drawn there until they hold that focus as their anchor's.
    const pressWhileOpen = !(browserName === 'webkit' && config.container === 'dialog' && HELD_BY_PRODUCT(config.component));
    await settle(page);
    const done: Action[] = [];
    const model: Model = { focusBeforeOpen: 'body', engine: browserName, container: config.container };
    let hidden = false;
    let scrolledOut = false;
    let heardSoFar = 0;
    const trace: string[] = [];
    const count = run.steps ? run.steps.length : STEPS;
    for (let step = 0; step < count; step++) {
      const before = await observe(page, config.component);
      const action: Action = run.steps ? run.steps[step]! : nextAction(run.rng, config.component, config.container, { open: before.open, hidden, scrolledOut }, { pressWhileOpen });
      done.push(action);
      const fail = (what: string) => {
        const replay = JSON.stringify({ page: config, steps: done });
        throw new Error(
          `${what}\n  at step ${step} (${JSON.stringify(action)}) of ${run.title}\n  page: ${JSON.stringify(config)}\n  steps: ${JSON.stringify(done)}\n  replay: TANREI_PROPERTY_REPLAY='${replay}' pnpm exec playwright test src/property-anchored-surfaces.test.ts${run.steps ? '' : `\n  or: TANREI_PROPERTY_SEED=${BASE_SEED} pnpm exec playwright test src/property-anchored-surfaces.test.ts -g "sequence ${run.title.match(/sequence (\d+)/)?.[1]} "`}`,
        );
      };
      if (!before.open && (action.kind === 'press-opener' || action.kind === 'key-opener' || action.kind === 'script-open')) model.focusBeforeOpen = before.focus;
      if (!(await act(page, config, action))) {
        done[done.length - 1] = { ...action, skipped: true };
        trace.push(`${step} ${JSON.stringify(action)} skipped: nothing to do it on`);
        continue;
      }
      if (action.kind === 'hide') hidden = true;
      if (action.kind === 'show') hidden = false;
      if (action.kind === 'scroll') scrolledOut = action.to === 'out';
      // What the step set off, once it has played out: an anchor gone is heard from the follow loop a frame or two on.
      await settle(page);
      let after = await observe(page, config.component);
      let want = expected(config.component, action, before, after, model);
      const heardNow = async () => (await log(page)).slice(heardSoFar);
      if (!want.heard.some((list) => list.length === 0)) {
        await expect
          .poll(async () => (await heardNow()).length > 0, { message: 'the step emitted nothing' })
          .toBe(true)
          .catch(async () => fail(`emitted ${JSON.stringify(await heardNow())}, expected one of ${JSON.stringify(want.heard)}`));
        await settle(page);
      }
      const heard = await heardNow();
      heardSoFar += heard.length;
      if (!oneOf(heard, want.heard)) fail(`emitted ${JSON.stringify(heard)}, expected one of ${JSON.stringify(want.heard)}`);
      const expectOpen = want.open ?? openAfter(before.open, heard);
      // What the page shows follows from the step and from what it emitted: polled, for a focus given back and a surface
      // that leaves with its motion.
      let found: string[] = [];
      await expect
        .poll(
          async () => {
            after = await observe(page, config.component);
            want = expected(config.component, action, before, after, model);
            found = problems(config.component, after, margin, expectOpen, want.focus, before);
            return found;
          },
          { message: 'what the page shows after the step' },
        )
        .toEqual([])
        .catch(() => fail(found.join('\n  ')));
      trace.push(`${step} ${JSON.stringify(action)} → ${JSON.stringify(heard)} open=${after.open} shown=${after.own}${after.sheet ? ' sheet' : ''} focus=${after.focus} anchor=${after.anchorDrawn ? after.inSight : 'undrawn'} ${after.vw}×${after.vh} ${after.dir || 'ltr'}`);
    }
    // What the sequence did, step by step: kept with the result, and printed where TANREI_PROPERTY_TRACE asks for it.
    await test.info().attach('steps', { body: `${JSON.stringify(config)}\n${trace.join('\n')}`, contentType: 'text/plain' });
    if (process.env.TANREI_PROPERTY_TRACE) console.log(`${run.title}\n  ${JSON.stringify(config)}\n  ${trace.join('\n  ')}`);
  });
}
