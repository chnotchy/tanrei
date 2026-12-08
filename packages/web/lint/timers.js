// The lint rule `tanrei/timers`: a component starts no timer, frame callback or microtask of its own
// (`setTimeout`, `setInterval`, `requestAnimationFrame`, `requestIdleCallback`, `queueMicrotask`), called or handed on
// as a value, as a global or on whatever it is reached from (`window.setTimeout`, `globalThis.requestAnimationFrame`).
// The moments a component waits for are owned by the primitives (src/primitives/), each written once:
//
//   the frame's read phase           `readInPhase()` (read-phase.ts): read the layout after the frame's own, before paint
//   the end of the turn of a render  `readTogether()` (read-together.ts): read with every other host of the turn
//   the first paint and frames       `afterFirstPaint()`, `afterTwoFrames()`, `Settle` (first-paint.ts, motion.ts)
//   a motion held to the next frame  `startFromNextFrame()`, `startTogetherFromNextFrame()` (motion.ts)
//   a motion's end                   `AppearController`, `AnimatedSize` (motion.ts): its transitions' own `finished`
//   what moves under an overlay      `FollowController` (follow.ts)
//   a press until its click          `PressUntilClick` (press-until-click.ts): or the task after it ends, if none comes
//   a wait the spec names            `ShowDelay`, `PressController`, `PausedAnnouncement` (show-delay.ts, press.ts,
//                                    paused-announcement.ts); a new one goes into a primitive first
//
// Why: an imperative timer patches over an ordering problem — what the component needs is not in place yet, and a frame
// or a few milliseconds later it was, on the machine it was written on. On a runner shard, slower and busier than a
// Mac, it is not: a first frame is drawn before the patch lands, a test reads between the two, and the first-frame and
// timing tests fail once in fifty runs. The primitive names the moment instead of guessing at it, and a test can hold
// it (the page clock holds a primitive's timer; a frame is read by `sampleFrames()`).
//
// `queueMicrotask` belongs here: in the components it either reads with the other hosts of the turn, which is
// `readTogether()`, or runs after another listener of the same event, which is an order the component does not own.
// `clearTimeout`, `cancelAnimationFrame` and a `typeof requestAnimationFrame` feature check start nothing and are not
// refused; a name bound in the module (a parameter, an import) is not the global and is not refused either.
//
// The sites written before the rule are listed in lint/timers.allowlist, one line per site, by the file (under
// src/components/), where in it (`Class.member`, or the top-level name), and what it calls. The list only shrinks: a
// site beyond the lines for its place is refused, and a line no site matches any more is refused too (take it off).
// The rest of src/ (the primitives, and the modules outside the components) is not held by this rule: owning these
// moments is what the primitives are for.
//
// Written for oxlint's JS plugins (ESLint's rule API): run by `pnpm --filter @tanrei/web lint` (.oxlintrc.json, through
// lint/tanrei.js), held by test/timers.test.mjs.
import { allowlistSchema, allowlisted, nameOf } from './sites.js';

/** The calls refused, each with the primitives that own the moment it waits for. */
export const TIMERS = new Map([
  [
    'requestAnimationFrame',
    'For a read after the frame\'s layout, ask for the frame\'s read phase: `readInPhase(this, read)` (src/primitives/read-phase.ts). For the first frames, `afterFirstPaint()`, `afterTwoFrames(done)` or a `Settle` (src/primitives/motion.ts); for a motion held from the next frame, `startFromNextFrame()`; for what moves under an overlay, `FollowController` (src/primitives/follow.ts).',
  ],
  [
    'setTimeout',
    'A motion\'s end is its own `finished` (`AppearController`, `AnimatedSize`, src/primitives/motion.ts), never a duration waited out. A wait the spec names is a controller in src/primitives/ that owns it (`ShowDelay`, `PressController`, `PausedAnnouncement`): a new one goes into a primitive first. A press answered as it came down, whose click is not answered again, is held until that click — or the task after the press ends — by `PressUntilClick` (src/primitives/press-until-click.ts). For what is not in place yet, read it when it is: `readTogether()` (src/primitives/read-together.ts) or `readInPhase()` (src/primitives/read-phase.ts).',
  ],
  ['setInterval', 'A repeated wait the spec names is a controller in src/primitives/ that owns it, as `ShowDelay` and `PressController` own theirs: a new one goes into a primitive first. A motion is a CSS transition or animation, never stepped by a timer.'],
  ['requestIdleCallback', 'Work put off until the page is idle has no moment a test can hold, and an engine (WebKit) has no idle callback: read with the turn, `readTogether()` (src/primitives/read-together.ts), or in the frame\'s read phase, `readInPhase()` (src/primitives/read-phase.ts).'],
  [
    'queueMicrotask',
    'To read with every other host of the turn, after the updates queued so far, ask `readTogether(read)` (src/primitives/read-together.ts): all the reads, then the writes they return. To run after another listener of the same event, say in the component what it waits for (the event\'s end, a state) instead of a microtask.',
  ],
]);

const MESSAGE =
  'A component calls `{{timer}}` itself. An imperative timer patches over an ordering problem — what it waits for was in place a frame or a few milliseconds later on the machine it was written on — and makes the first-frame and timing tests flaky on a slower, busier runner. ' +
  'Use the primitive that owns the moment. {{primitive}} ' +
  'Sites written before this rule are listed in lint/timers.allowlist, which only shrinks: do not add a line.';

const STALE = 'lint/timers.allowlist lists {{count}} more `{{what}}` in `{{where}}` than this file makes: take the line off (the list only shrinks).';

/** Whether an identifier that names the global is only asked about (`typeof requestAnimationFrame`, a type's `typeof setTimeout`). */
function onlyAsked(identifier) {
  const parent = identifier.parent;
  if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return true;
  for (let at = parent; at; at = at.parent) if (at.type === 'TSTypeQuery' || at.type === 'TSTypeReference' || at.type === 'TSTypeAnnotation') return true;
  return false;
}

/** The rule, in ESLint's shape (`meta`, `create(context)`), which oxlint's JS plugins take. */
const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A component waits for a frame, a turn or a time only through the primitives that own the moment (src/primitives/).' },
    messages: { timer: MESSAGE, stale: STALE },
    schema: allowlistSchema('timers.allowlist'),
  },
  create(context) {
    const sites = allowlisted(context, 'timers.allowlist');
    if (sites.exempt) return {};
    const saw = (node, timer) => sites.saw(node, timer, 'timer', { timer, primitive: TIMERS.get(timer) });
    return {
      // On whatever it is reached from: `window.setTimeout(…)`, `this.ownerDocument.defaultView?.requestAnimationFrame(…)`.
      MemberExpression(node) {
        const timer = nameOf(node.property, node.computed);
        if (timer && TIMERS.has(timer)) saw(node.property, timer);
      },
      // `const { setTimeout } = window` takes it as surely as `window.setTimeout` does.
      ObjectPattern(node) {
        for (const property of node.properties) {
          if (property.type !== 'Property') continue;
          const timer = nameOf(property.key, property.computed);
          if (timer && TIMERS.has(timer)) saw(property.key, timer);
        }
      },
      'Program:exit'(program) {
        // The global itself: every reference the module does not bind, called or handed on (`new Promise(requestAnimationFrame)`).
        const references = [...context.sourceCode.scopeManager.globalScope.through].sort((a, b) => a.identifier.range[0] - b.identifier.range[0]);
        for (const { identifier } of references) if (TIMERS.has(identifier.name) && !onlyAsked(identifier)) saw(identifier, identifier.name);
        sites.stale(program, 'stale');
      },
    };
  },
};

export { rule };

export default {
  meta: { name: 'tanrei' },
  rules: { timers: rule },
};
