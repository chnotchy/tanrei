// A worker that computes a layer's page sheet (./sheet.js): the token engine and the build's emitter run here, off the
// page's thread, so that the page that asks for it answers its reader meanwhile. It holds only what a sheet is computed
// from (./sheet-data.ts), not the Studio. It says `{ started: true }` once its script has run; then, one message in,
// `{ id, layer }`; one out, `{ id, css }`, or `{ id, error }` for a layer that cannot be computed. ./page-sheet.ts is
// the page's side.
//
// Built as a classic script (Vite's `worker.format: 'iife'`), the same file can be run by a page itself, before its
// body is parsed, where the page cannot be drawn until it holds the sheet: the parser waits for a script it is given
// in the head, and nothing of the body is drawn meanwhile, in every engine. Run so, it serves no messages: it sends its
// own element a `PAGE_SHEETS_EVENT` whose detail is the page sheet (`{ pageSheet(layer) }`), and the page computes what it
// needs there and then. Everything a sheet is computed from is in the file, so the promise `pageSheet` returns settles
// in the microtasks that follow the script, before the parser reads on.
import { pageSheets } from './sheet-data';
import { answer, type SheetRequest } from './sheet-answer.js';
import { PAGE_SHEETS_EVENT } from './page-sheets-event';

const element = typeof document === 'undefined' ? null : document.currentScript;
if (element) {
  element.dispatchEvent(new CustomEvent(PAGE_SHEETS_EVENT, { detail: pageSheets }));
} else {
  // Its script is in and run: the page's side gives up a worker that has not said so in time (./page-sheet.ts).
  postMessage({ started: true });
  // The default system's sheet is needed for every layer's: it is computed from the start, while the first request comes.
  pageSheets.warm();

  addEventListener('message', (event: MessageEvent<SheetRequest>) => {
    void answer(pageSheets, event.data).then((said) => postMessage(said));
  });
}
