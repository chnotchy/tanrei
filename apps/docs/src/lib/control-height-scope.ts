// A part of the page drawn at a control height of its own: a fixture that names one (its stage carries
// `data-control-height`, packages/web/test/harness.ts) and the Size and density page's compact example
// (components/visuals/ControlHeightExample.astro). It sets the control height and the minimum target on itself, as a
// product's layer sets them for the whole system; the tokens that read them are resolved where they are declared, so it
// carries `data-tanrei-contrast` as well, which declares the whole token set again on it — the default system's, a
// preset's scope and a look's stylesheet alike (`:root, [data-tanrei-contrast]`). That attribute is also the contrast it
// is drawn in: it is given the page's, and follows it — the reader's choice on the root (lib/appearance.ts), or, where
// the root names none, the device's (`prefers-contrast: more` draws the high contrast on a root that names none).
import { CONTRAST_ATTR } from './appearance';

const MORE = matchMedia('(prefers-contrast: more)');
const scopes = new Set<HTMLElement>();
let watching = false;

/** The contrast the page is drawn in, as `data-tanrei-contrast` names it: medium, high, or empty for the standard one. */
export function pageContrast(root: HTMLElement = document.documentElement): string {
  return root.getAttribute(CONTRAST_ATTR) ?? (MORE.matches ? 'high' : '');
}

function draw(scope: HTMLElement) {
  const contrast = pageContrast();
  if (scope.getAttribute(CONTRAST_ATTR) !== contrast) scope.setAttribute(CONTRAST_ATTR, contrast);
}

function drawAll() {
  for (const scope of scopes) {
    if (scope.isConnected) draw(scope);
    else scopes.delete(scope);
  }
}

/** Draws `scope` in the page's contrast now, before it is connected where it is new, and whenever the page's changes. */
export function followPageContrast(scope: HTMLElement): void {
  if (!watching) {
    watching = true;
    new MutationObserver(drawAll).observe(document.documentElement, { attributes: true, attributeFilter: [CONTRAST_ATTR] });
    MORE.addEventListener('change', drawAll);
  }
  scopes.add(scope);
  draw(scope);
}
