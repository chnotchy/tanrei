// Keeps each snackbar in the page as it is shown, and what its host's live regions say as they say it, so that a test
// reads them afterwards from what was kept rather than from the page. A message with no action leaves by itself 4 s
// after it is shown (the snackbar's short timeout) and its host empties its live regions as it leaves; on a busy CI
// runner the steps between the action that shows one and a read of it took longer than that (it had left, and the read
// waited 30 s for it in vain).
//
//   await context.addInitScript(KEEP_SNACKBARS, { host: 'tanrei-snackbar-host.docs-snackbars' });   // before any script
//   await page.evaluate(KEEP_SNACKBARS, { within: ['[data-export-sheet]'] });                      // or from now on
//   const [first] = await snackbarsShown(page);

/**
 * Run in the page (`addInitScript` or `evaluate`): from now on, each snackbar as it is shown (its popover opens) is
 * pushed onto `window.__snackbars` — what it says, its status, whether it is in a host that matches `host`, and the text
 * of each element `read` names at that moment (`null` where there is none) — and what a host's live regions say onto
 * `window.__announced`: its role, its text and whether the region is in a host that matches `host`. A host's regions are
 * watched from the moment a snackbar is about to be shown in it (`beforetoggle`, before the host writes the region a
 * frame later).
 *
 * `toggle` and `beforetoggle` do not cross a shadow root: a snackbar shown inside one (a modal sheet's) reaches only the
 * shadow roots of the elements `within` names, which are listened to as the document is. Those that do not exist yet
 * (as before the page's scripts run) are not.
 * @param {{ host?: string, within?: string[], read?: Record<string, string> }} [options]
 */
export const KEEP_SNACKBARS = ({ host = 'tanrei-snackbar-host', within = [], read = {} } = {}) => {
  window.__snackbars = [];
  window.__announced = [];
  const watched = new WeakSet();
  const observer = new MutationObserver((records) => {
    for (const { target } of records) {
      const region = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      if (!region?.matches('.announce') || !region.textContent) continue;
      window.__announced.push({ role: region.getAttribute('role'), text: region.textContent, inHost: region.getRootNode().host?.matches(host) ?? false });
    }
  });
  const watch = (event) => {
    const root = event.target.localName === 'tanrei-snackbar' && event.newState === 'open' ? event.target.parentNode?.shadowRoot : null;
    if (!root || watched.has(root)) return;
    watched.add(root);
    observer.observe(root, { childList: true, characterData: true, subtree: true });
  };
  const keep = (event) => {
    const snackbar = event.target;
    if (snackbar.localName !== 'tanrei-snackbar' || event.newState !== 'open') return;
    const shown = { message: snackbar.message, status: snackbar.status, inHost: !!snackbar.closest(host) };
    for (const [name, selector] of Object.entries(read)) shown[name] = document.querySelector(selector)?.textContent ?? null;
    window.__snackbars.push(shown);
  };
  for (const root of [document, ...within.map((selector) => document.querySelector(selector)?.shadowRoot)]) {
    root?.addEventListener('beforetoggle', watch, true);
    root?.addEventListener('toggle', keep, true);
  }
};

/**
 * The snackbars shown so far (KEEP_SNACKBARS), once one has been.
 * @param {import('@playwright/test').Page} page
 */
export const snackbarsShown = (page) => page.waitForFunction(() => window.__snackbars.length > 0 && window.__snackbars).then((handle) => handle.jsonValue());

/**
 * What the live region of a kind (`status` or `alert`) of a host that matches KEEP_SNACKBARS's `host` said first, once
 * it has said something.
 * @param {import('@playwright/test').Page} page
 * @param {string} role
 */
export const announced = (page, role) =>
  page.waitForFunction((role) => window.__announced.find((said) => said.inHost && said.role === role)?.text || false, role).then((handle) => handle.jsonValue());
