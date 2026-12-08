import type { Page } from '@playwright/test';

/**
 * A `wheel` listener added to the window or the document, or taken off it, has WebKit restyle the whole document at its
 * next read of a style: it keeps in every element's style whether the page listens for the wheel. On a page of 3,000
 * rows and 200 buttons with the package's stylesheets, that read took 40–47 ms in WebKit, against nothing in
 * Chromium and Firefox (an element's own `wheel` listener cost 9 ms there). So what the package listens for
 * on the window or the document while a person uses the page (the acts that end a still pointer, MOT-3; the scrolling
 * that ends a table of contents' hold, TOC-12) is listened for from its first use, or from the element's connection, to
 * the end of the page or of the element — never from one interaction to the next.
 *
 * Playwright's WebKit on Linux, as CI runs it, does the same for a `pointermove` listener on the document, and far
 * more dearly: on the Button's documentation page, in the CI image on 2 CPUs, the read after one was added or taken off
 * took 450–500 ms for a listener that may cancel and 8–10 ms for a passive one (none in WebKit on macOS, in Chromium or
 * in Firefox). What follows the pointer for a while (a popover, POP-48; a tooltip, TIP-1; a switch's drag, SWT-19; a
 * list's, LST-36; a touch held in a menu's area, MNU-60; files dragged within a drop zone, DRZ-7), and what notes where
 * a pointer last was (a menu, a select's or a combobox's list: MNU-8, SEL-32, CMB-26), hears it through one listener
 * kept from the first connection (`DocumentPointerMoves`, src/primitives/document-pointer-moves.ts).
 *
 * `countListeners(page, types)` starts counting, in the page, every listener of one of `types` (a regular expression's
 * source, matched against the whole type) added to or taken off the window or the document; `listenersCounted()`
 * returns what was counted since, each as `<method> <type> on the <window|document>`. `countWheelListeners()` counts
 * `wheel` and `mousewheel`. The count is the page's: a test reads it, it measures no time.
 */
export const countListeners = (page: Page, types: string): Promise<void> =>
  page.evaluate((source) => {
    const counted: string[] = [];
    const pattern = new RegExp(`^(?:${source})$`);
    (window as unknown as { __countedListeners: string[] }).__countedListeners = counted;
    for (const method of ['addEventListener', 'removeEventListener'] as const) {
      const own = EventTarget.prototype[method] as (this: EventTarget, ...args: unknown[]) => void;
      // The page's own method, with the call noted where it is one of the types on the window or the document.
      EventTarget.prototype[method] = function (this: EventTarget, ...args: unknown[]) {
        const type = String(args[0]);
        if ((this === window || this === document) && pattern.test(type)) counted.push(`${method} ${type} on the ${this === window ? 'window' : 'document'}`);
        own.apply(this, args);
      } as unknown as EventTarget['addEventListener'];
    }
  }, types);

export const listenersCounted = (page: Page): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __countedListeners: string[] }).__countedListeners]);

export const countWheelListeners = (page: Page): Promise<void> => countListeners(page, '(mouse)?wheel');
