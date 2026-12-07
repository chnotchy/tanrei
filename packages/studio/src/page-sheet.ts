// The page's side of the page sheet's worker (./sheet-worker.ts): `pageSheetInWorker(layer)` resolves with the layer's
// sheet for a page whose root holds the default system's (./sheet.js, the core's `pageSheet`'s), computed off the page's
// thread, and rejects with why a layer has none. One worker serves every request of the page; it is let go once nothing
// has been asked of it for a while, since it holds the token documents and the pipeline, and started again when it is
// next needed.
//
// A host bundles it with Vite, which builds the worker into a file of its own: give `worker.plugins` the Studio's plugin
// as well (`@tanrei/studio/vite`), and `worker.format` 'es' — or 'iife', where the host also runs the worker's file as
// a classic script of a page, to compute a sheet before the page is drawn (./sheet-worker.ts).

/** How long a worker that has nothing to do is kept, in milliseconds. */
const IDLE = 10_000;

/**
 * How long a worker has to say it started (its script fetched and run), in milliseconds. Measured with the docs' built
 * worker (1.1 MB; 161 kB gzipped) on a laptop, from `new Worker` to its word, eight times in each engine: at most 0.13 s
 * in Chromium, 0.11 s in Firefox and 0.78 s in WebKit with nothing cached, 0.15 s with the script cached. CI's engines
 * run about three times slower (2.4 s), and a reader on a slow mobile network (about 50 kB/s) fetches the script in
 * some 3 s before a slow device runs it: 20 s leaves several times the slowest of those. A worker that has not started
 * by then is not coming: its script was held by the network, and what waits on it would wait for good.
 */
const START = 20_000;

type Answer = { started: true } | { id: number; css: string } | { id: number; error: string };

let worker: Worker | null = null;
let last = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
const waiting = new Map<number, { resolve(css: string): void; reject(error: Error): void }>();

function stop(reason?: Error) {
  worker?.terminate();
  worker = null;
  for (const { reject } of waiting.values()) reject(reason ?? new Error('the page sheet’s worker stopped'));
  waiting.clear();
}

/**
 * `made` is the worker every request is sent to, until it stops. One that has not said it started within START (its
 * script held by the network, never answered: no engine gives it an error then) is given up, and every request waiting
 * on it fails, as for a worker that could not start; the next request starts another.
 */
function serve(made: Worker): Worker {
  const late = setTimeout(() => {
    if (worker === made) stop(new Error(`the page sheet’s worker did not start within ${START / 1000} s`));
  }, START);
  made.addEventListener('message', (event: MessageEvent<Answer>) => {
    const answer = event.data;
    if ('started' in answer) return clearTimeout(late);
    const asked = waiting.get(answer.id);
    if (!asked) return;
    waiting.delete(answer.id);
    if ('css' in answer) asked.resolve(answer.css);
    else asked.reject(new Error(answer.error));
    if (!waiting.size) idle = setTimeout(() => stop(), IDLE);
  });
  // A worker that cannot start (its file refused or not found) or that throws: every request waiting on it fails.
  made.addEventListener('error', (event) => {
    event.preventDefault();
    stop(new Error(`the page sheet’s worker failed: ${event.message || 'it could not start'}`));
  });
  worker = made;
  return made;
}

const started = (): Worker => worker ?? serve(new Worker(new URL('./sheet-worker.ts', import.meta.url), { type: 'module' }));

/** The layer's sheet for a page whose root holds the default system's, computed in the worker. */
export function pageSheetInWorker(layer: object): Promise<string> {
  clearTimeout(idle);
  const id = ++last;
  return new Promise<string>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    started().postMessage({ id, layer });
  });
}
