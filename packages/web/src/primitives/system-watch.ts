import type { ReactiveController, ReactiveControllerHost } from 'lit';

// A choice of kind that a component draws from script (a glyph it chooses, markup it orders) is read from the cascade
// when it renders. A design system is switched on the document's root — `data-tanrei-system`,
// `data-tanrei-theme`, a class or an inline token — without touching the component, so the component would keep the
// old choice until something else rendered it. SystemWatchController renders its host again whenever the root's
// attributes change: one observer for the page, every connected host told. (A choice drawn by CSS alone needs none.)
//
// A host that lays itself out from what its text measures is told too (`changed`): a token of the root changes the
// text in the frame that styles it, and the host decides its layout for that text before the frame, in the observer's
// microtask after the write — not in a resize observer's report of the text, where a write that changes a size
// reported already leaves it undelivered.

type Host = ReactiveControllerHost & Element;

const watches = new Set<SystemWatchController>();
let observer: MutationObserver | null = null;

function watch() {
  if (observer || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  observer = new MutationObserver(() => {
    for (const watch of watches) watch.told();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tanrei-system', 'data-tanrei-theme', 'class', 'style'] });
}

export class SystemWatchController implements ReactiveController {
  /** `changed`: called after the host is asked to render again, each time the root's attributes change. */
  constructor(
    private readonly host: Host,
    private readonly changed?: () => void,
  ) {
    host.addController(this);
  }

  /** @internal The root's attributes changed. */
  told() {
    this.host.requestUpdate();
    this.changed?.();
  }

  hostConnected() {
    watches.add(this);
    watch();
  }

  hostDisconnected() {
    watches.delete(this);
    if (watches.size === 0) {
      observer?.disconnect();
      observer = null;
    }
  }
}
