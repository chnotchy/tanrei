// The package's lint plugin, `tanrei/*`: every rule of lint/, for .oxlintrc.json. Each rule's module says what it
// refuses and why, and is a plugin of its own too, which its test loads alone.
import elementBase from './element-base.js';
import flatParent from './flat-parent.js';
import keptFocus from './kept-focus.js';
import layoutReads from './layout-reads.js';
import observeInReport from './observe-in-report.js';
import timers from './timers.js';

export default {
  meta: { name: 'tanrei' },
  rules: { ...elementBase.rules, ...flatParent.rules, ...keptFocus.rules, ...layoutReads.rules, ...observeInReport.rules, ...timers.rules },
};
