// One resize observer for every host that lays out when one of its parts changes size (a dialog, a side sheet, a
// date-time picker, a snackbar): a frame reports every element that changed size in one callback, and the hosts they belong to lay
// out together. An observer of each host's own reported in callbacks of their own, each laying its host out after the
// one before had written.

/** Whom each observed element is watched for: the layout of the host that watches it last. */
const owners = new WeakMap<Element, () => void>();

const resizes =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        for (const entry of entries) owners.get(entry.target)?.();
      });

/**
 * What one host watches with the shared observer, and the layout it asks for when any of it changes size. It is also
 * the watch an `ActionWatch` holds (src/primitives/actions.ts): `hold()` and `resume()` stop and start observing an
 * element that stays the host's.
 */
export class ResizeWatch {
  /** Each element watched for this host, and how it is observed. */
  private readonly watched = new Map<Element, ResizeObserverOptions | undefined>();

  constructor(private readonly onResize: () => void) {}

  /** Watches `element` for this host. Observed once; an element another host watched is this host's from now on. */
  watch(element: Element, options?: ResizeObserverOptions) {
    if (!resizes || this.watches(element)) return;
    owners.set(element, this.onResize);
    this.watched.set(element, options);
    resizes.observe(element, options);
  }

  /** Whether `element` is watched for this host now (not moved into another host's watch since). */
  watches(element: Element): boolean {
    return this.watched.has(element) && owners.get(element) === this.onResize;
  }

  /** What this host watches now. */
  elements(): Element[] {
    return [...this.watched.keys()].filter((element) => this.watches(element));
  }

  /** Stops watching `element`; one moved into another host's watch is that host's to watch. */
  unwatch(element: Element) {
    if (this.watches(element)) {
      resizes?.unobserve(element);
      owners.delete(element);
    }
    this.watched.delete(element);
  }

  /** Stops observing `element`, which stays this host's: `resume()` observes it again. */
  hold(element: Element) {
    if (this.watches(element)) resizes?.unobserve(element);
  }

  /** Observes `element` again, as it was watched, while it is still this host's: it is reported in the next delivery. */
  resume(element: Element) {
    if (this.watches(element)) resizes?.observe(element, this.watched.get(element));
  }

  /** Stops watching all of it, as the host disconnects; an element moved into another host is that host's to watch now. */
  stop() {
    for (const element of this.watched.keys()) {
      if (owners.get(element) !== this.onResize) continue;
      resizes?.unobserve(element);
      owners.delete(element);
    }
    this.watched.clear();
  }
}
