/**
 * What measures text hears the page's faces arrive. A text laid out while the face it asks for is loading is drawn,
 * and measured, in a fallback face of another width; the measurement has to be taken again once the face is there.
 *
 * The set of fonts says a load is over with `loadingdone` (and `loadingerror`), but not always: WebKit on Linux does not
 * fire `loadingdone` for a face that was already loading when the listener was added, though `document.fonts.ready`
 * resolves (a marquee text kept the width of its fallback face, 400.4 px where Inter draws 426.8, and never measured
 * again). So a watcher told that it measured while `document.fonts.status` was `loading` (`measured()`) is also told
 * when `document.fonts.ready` resolves — a load that is over whether or not an event said so.
 *
 * A face a script adds to the set (`document.fonts.add()`) once it has loaded — one made from its bytes, or loaded
 * with `load()` first — is never loading in the set, so no event tells of it, in any engine; nor of a face taken out
 * (`delete()`, `clear()`). Each changes the face its family's text is drawn in all the same (a marquee text kept the
 * fallback's 339 px where the added face drew 247.6). So the set's `add`, `delete` and `clear` are heard
 * (`hearChanges`): a face added or taken out has every watcher told in the next frame, outside any resize observer's
 * report, with no cost to a frame in which the set does not change.
 *
 * One subscription to the page's fonts for every watcher (not one per host: a page of a thousand checkboxes had two
 * thousand), none once no watcher is connected, and one wait on `ready` for every watcher that measured while loading.
 */

/**
 * What a watcher is told: the faces whose load ended when an event names them; none when `ready` resolved, or when a
 * script added a face to the set or took faces out of it.
 */
export type FacesChanged = (faces?: readonly FontFace[]) => void;

const fontSet = (): FontFaceSet | undefined => (typeof document === 'undefined' ? undefined : document.fonts);

const connected = new Map<FacesWatch, FacesChanged>();
/** The watchers that measured while a face was loading, told when the faces are ready. */
const waiting = new Set<FacesWatch>();
/** The `ready` promise waited on: one wait for each, however many watchers measured while it was pending. */
let awaited: Promise<FontFaceSet> | null = null;

function loadEnded(event: Event) {
  const faces = (event as Event & { fontfaces?: readonly FontFace[] }).fontfaces;
  for (const changed of [...connected.values()]) changed(faces);
}

type SetMethod = (this: FontFaceSet, face?: FontFace) => unknown;
/**
 * Ours, standing in front of each of the set's methods that add a face or take faces out (`hearChanges`): the method it
 * calls, and whether that was the set's own property (else the method of `FontFaceSet.prototype`) — put back when the
 * last watcher leaves.
 */
const hearing = new Map<string, [ours: SetMethod, method: SetMethod, own: boolean]>();
/** Whether a face was added to the set or taken out of it since the last frame callback (`askStatus`). */
let setChanged = false;

/**
 * A face was added to the set, or taken out of it: every watcher is told in the next frame callback (`askStatus`) —
 * once for every change made meanwhile (a product adds its faces one after another), and outside any resize observer's
 * report, which a measurement's write inside would leave undelivered.
 */
function heard() {
  if (!connected.size) return;
  setChanged = true;
  askSoon();
}

/**
 * Stands in front of the set's `add`, `delete` and `clear` (on the set itself, not on `FontFaceSet.prototype`: another
 * set — a worker's — draws no text of the page): each does what it did, then tells the watchers once the face it added
 * or took out has loaded (`loaded`: at once for a face that has; a face added while loading, or reported `error` while
 * its file is still on the way as WebKit does for a `swap` face, when that load ends). A method still ours from before
 * (one that something stood in front of when the last watcher left) is not stood in front of twice.
 */
function hearChanges(fonts: FontFaceSet) {
  const methods = fonts as unknown as Record<string, SetMethod>;
  for (const name of ['add', 'delete', 'clear']) {
    if (hearing.has(name)) continue;
    const method = methods[name]!;
    const ours: SetMethod = function (face) {
      const result = method.call(this, face);
      void Promise.resolve(face?.loaded).then(heard, heard);
      return result;
    };
    hearing.set(name, [ours, method, Object.hasOwn(fonts, name)]);
    methods[name] = ours;
  }
}

/**
 * Puts the set's own methods back. One that something else now stands in front of (it took ours to call, as ours took
 * the set's) is left there: taking ours away would take that one with it. Ours then tells no watcher, as none is
 * connected (`heard`), and it is used again when one is.
 */
function stopHearing(fonts: FontFaceSet) {
  const methods = fonts as unknown as Record<string, SetMethod>;
  for (const [name, [ours, method, own]] of hearing) {
    if (methods[name] !== ours) continue;
    if (own) methods[name] = method;
    else delete methods[name];
    hearing.delete(name);
  }
}

/**
 * The watchers that measured since the last frame, and the frame callback that asks the set of fonts whether a face is
 * loading. `document.fonts.status` is a read of the page's style: WebKit brings the whole document's style up to date to
 * answer it. Asked in the task of a measurement — a Button's label changed by a press, a list's mark — it styled the
 * page once more in the task of the press, before its frame (a press on a docs page with ten thousand elements: 7 to
 * 50 ms each time in CI's WebKit). Asked in the next frame callback instead, it is answered with the style that frame
 * computes anyway, once for every watcher that measured meanwhile. A face that started loading in the measurement's
 * layout is still loading then, or its load has ended, and then `loadingdone` has told every connected watcher (the
 * listener was there before that load began; a load it was not there for is `unheard`).
 */
const asked = new Set<FacesWatch>();
/** Whether a load that was under way when the page's fonts were first listened to (`connect`) is still under way. */
let unheard = false;
/**
 * Whether the page's fonts were first listened to while the document was loading, and the set has not been asked
 * since whether a load is under way (`connect`). Until it is, a watcher that measures is asked about in the next frame
 * callback with the others: if a load is under way then, it waits for the faces as one `connect` found would; if none
 * is, one may have ended since it measured with no event to say so, and it is told to measure again there.
 */
let connecting = false;
/** The frame callback that asks the set (`askStatus`), while one is requested. */
let frame = 0;

function askSoon() {
  if (!frame) frame = requestAnimationFrame(askStatus);
}

function askStatus() {
  frame = 0;
  const fonts = fontSet();
  const watches = [...asked].filter((watch) => connected.has(watch));
  asked.clear();
  if (setChanged) {
    setChanged = false;
    for (const changed of [...connected.values()]) changed();
  }
  if (!fonts) return;
  const loading = fonts.status === 'loading';
  if (connecting) {
    connecting = false;
    if (loading) void fonts.ready.then(() => (unheard = false));
    else {
      unheard = false;
      for (const watch of watches) connected.get(watch)?.();
      return;
    }
  }
  if (loading) for (const watch of watches) waitFor(watch, fonts);
}

/** `watch` is told when the faces are ready. */
function waitFor(watch: FacesWatch, fonts: FontFaceSet) {
  waiting.add(watch);
  awaitReady(fonts);
}

function awaitReady(fonts: FontFaceSet) {
  const ready = fonts.ready;
  if (ready === awaited) return;
  awaited = ready;
  void ready.then(() => {
    if (awaited === ready) awaited = null;
    // The faces are ready, so the load `connect` found is over too. Cleared only by that load's own `ready`, `unheard`
    // stayed set where WebKit had not settled it yet: a watcher told here measured again, waited on this settled
    // `ready`, and was told again in the next microtask — for ever, and the page never finished loading.
    unheard = false;
    // A watcher that measures again while another face is loading waits again, on the `ready` of that load.
    const told = [...waiting];
    waiting.clear();
    for (const watch of told) connected.get(watch)?.();
  });
}

export class FacesWatch {
  /** `changed`: measure again. Called after a face's load ends, and when the faces are ready after `measured()`. */
  constructor(private readonly changed: FacesChanged) {}

  /** Call when the host is connected. */
  connect() {
    const fonts = fontSet();
    if (!fonts || connected.has(this)) return;
    if (!connected.size) {
      fonts.addEventListener('loadingdone', loadEnded);
      fonts.addEventListener('loadingerror', loadEnded);
      hearChanges(fonts);
      // A load already under way is one no `loadingdone` may tell of (WebKit on Linux): until the faces are ready, a
      // measurement waits for them without asking. While the document is still loading one is taken to be under way,
      // and the set is asked in the next frame callback (`askStatus`), with the style that frame computes anyway:
      // `status` is a read of the page's style in WebKit, and `ready` in Chromium, and asked here — in the connection
      // of the page's first host, while its modules upgrade one kind of element after another — they styled the whole
      // page there and then, in a task of its own (three quarters of a second of a long page's load in CI's WebKit).
      if (document.readyState !== 'complete') {
        unheard = true;
        connecting = true;
        askSoon();
      } else if (fonts.status === 'loading') {
        unheard = true;
        void fonts.ready.then(() => (unheard = false));
      }
    }
    connected.set(this, this.changed);
  }

  /** Call when the host is disconnected: it is told nothing more, and the page's fonts are let go with the last watcher. */
  disconnect() {
    if (!connected.delete(this)) return;
    waiting.delete(this);
    if (connected.size) return;
    const fonts = fontSet();
    fonts?.removeEventListener('loadingdone', loadEnded);
    fonts?.removeEventListener('loadingerror', loadEnded);
    if (fonts) stopHearing(fonts);
  }

  /**
   * Call after the host measured its text (after the layout its reads forced, in which a face its text first asks for
   * starts loading): while a face is loading, `changed` is called once more when the faces are ready. Whether one is
   * loading is asked in the next frame callback (`askStatus`).
   */
  measured() {
    const fonts = fontSet();
    if (!fonts || !connected.has(this)) return;
    if (unheard && !connecting) return waitFor(this, fonts);
    askSoon();
    asked.add(this);
  }

}
