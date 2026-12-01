// A `focus()` that lands nowhere while the element, or what holds it, has an update to draw is kept until it has drawn
// (`TanreiElement`, src/primitives/element.ts). That is written once, in the base's `focus()`: an element says where its
// focus goes by overriding `delegateFocus()`, never `focus()` itself, so no element can lose the keeping by writing its
// own. Its own `blur()` gives a kept focus up: `super.blur()`, or `forgetKeptFocus()`. What a kept focus then does in
// the engines is held by `src/primitives/kept-focus.test.ts`.
//
// The check is the lint rule `tanrei/kept-focus` (lint/kept-focus.js), run over src/ by `pnpm --filter @tanrei/web
// lint`: read from the syntax, it sees an override however it is written (a method with or without `override`, a
// field, a signature over several lines). Held here: the package passes it, and it refuses each way of losing the
// keeping and passes the ways the package writes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileOf, fixture, lintPackage, pkg } from './oxlint.js';

/** Which of the rule's messages a diagnostic is: `focus`, `delegateFocus` or `blur`. */
const kind = (message) => (message.startsWith('`focus()` is written once') ? 'focus' : message.includes('super.delegateFocus(options)') ? 'delegateFocus' : message.includes('super.blur()') ? 'blur' : message);

/** Each diagnostic of `sources`, linted by the rule alone, as `<file>:<line> <kind>`. */
const refused = (sources) => {
  const { root, run } = fixture('kept-focus', sources);
  const { diagnostics } = run();
  return diagnostics.map((d) => `${fileOf(d, root)}:${d.labels[0].span.line} ${kind(d.message)}`).sort();
};

test('the package passes: focus() is written once, in the base, and every blur() gives up a kept focus', () => {
  const { diagnostics } = lintPackage();
  assert.deepEqual(
    diagnostics.filter((d) => d.code === 'tanrei(kept-focus)').map((d) => `${d.filename}:${d.labels[0]?.span.line}: ${d.message}`),
    [],
  );
});

test('focus() written by an element is refused however it is written; the base alone writes it', () => {
  const sources = {
    'a/a.ts': `export class A extends TanreiElement {
  override focus(options?: FocusOptions) {
    super.focus(options);
  }
}
export class B extends TanreiElement {
  focus(
    options?: FocusOptions,
  ) {}
}
export class C extends TanreiElement {
  override focus = () => {};
}
`,
    // The base itself, as a component: only its own file may write focus().
    'base/base.ts': fs.readFileSync(path.join(pkg, 'src/primitives/element.ts'), 'utf8'),
  };
  const found = refused(sources);
  assert.deepEqual(found.filter((line) => line.startsWith('a/')), ['a/a.ts:12 focus', 'a/a.ts:2 focus', 'a/a.ts:7 focus']);
  assert.ok(found.some((line) => line.startsWith('base/base.ts:') && line.endsWith(' focus')), `the base's focus() is seen outside its file: ${found}`);
});

test("a delegateFocus() that calls super.focus() is refused; one that focuses a part or the base's passes", () => {
  assert.deepEqual(
    refused({
      'a/a.ts': `export class A extends TanreiElement {
  protected override delegateFocus(options?: FocusOptions) {
    if (this.control) this.control.focus(options);
    else super.focus(options);
  }
}
export class B extends TanreiElement {
  protected override delegateFocus(options?: FocusOptions) {
    (this.control ?? null)?.focus(options);
  }
}
export class C extends TanreiElement {
  protected override delegateFocus(options?: FocusOptions) {
    if (!this.control) return super.delegateFocus(options);
    this.control.focus(options);
  }
}
`,
    }),
    ['a/a.ts:2 delegateFocus'],
  );
});

test('a blur() that gives up neither way is refused; super.blur() or forgetKeptFocus() passes', () => {
  assert.deepEqual(
    refused({
      'a/a.ts': `export class A extends TanreiElement {
  override blur() {
    this.control?.blur();
  }
}
export class B extends TanreiElement {
  override blur() {
    this.control?.blur();
    super.blur();
  }
}
export class C extends TanreiElement {
  override blur() {
    this.forgetKeptFocus();
    this.control?.blur();
  }
}
`,
    }),
    ['a/a.ts:2 blur'],
  );
});

test('a class that extends nothing is no element: its focus() and blur() are its own', () => {
  assert.deepEqual(
    refused({
      'a/a.ts': `export class Tip {
  focus(keyboard: boolean) {}
  blur() {}
}
`,
    }),
    [],
  );
});
