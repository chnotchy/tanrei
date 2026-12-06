---
'@tanrei/token-engine': patch
'@tanrei/cli': patch
---

Tokens: a count is a whole number, and an opacity, a fraction or a share lies between 0 and 1, and the build now says
so. `$extensions["dev.tanrei.range"]` takes, beside one lower bound (`minimum` or `exclusiveMinimum`), one upper bound
(`maximum` or `exclusiveMaximum`) and `multipleOf`, with JSON Schema's meaning. `multipleOf` takes only 1 (a whole
number): it is the one step a meaning fixes, and a fractional step cannot be held exactly in binary floating point.
A declaration with two lower or two upper bounds, an unknown key, a bound that is not a finite number, another
`multipleOf`, or bounds that leave no value (`minimum` above `maximum`) is refused.

Newly failing, in every system (the default system, a preset, and a product's layer in `tanrei build`, the error naming
the token, the value and the layer file or document that wrote it):

- a fractional count: `comp.code-block.syntax.max-length`, the `tab-size` of the code block and the text input,
  `sys.scroll-edge.blur.layers` and `comp.scroll-area.blur.layers`, and the `max-lines` of the link card and the
  snackbar (`2.5` lines is refused);
- a value below 0 or above 1 for the opacities, fractions and shares: the seven `sys.state.*` opacities,
  `sys.motion.appear.opacity`, `sys.shape.corner-smoothing`, the bottom sheet's `container.partial-fraction`, the
  busy pulse floor of the button and the button with menu, `comp.button.tone.container.opacity`, the callout's and the
  snackbar's icon opacity, the carousel's `container.min-scale`, the date-time picker's `time.unavailable-opacity`, the
  figure's `pattern.clear-extent`, the link's `site-icon.disabled-opacity`, the pulse floor of the loading and the
  progress indicators, the menu control's and the radio button's `ring.selected-width-share` and `fill.opacity`, the
  skeleton's `placeholder.last-line-inline-size` and `placeholder.dim-opacity`, the snackbar's
  `supporting-text.under-title.opacity`, `outline.opacity` and `action.tonal-layer.opacity`, and the Tab view's
  `transition.distance-fraction` and `transition.opacity` (`1.5` is refused).

No shipped value changes.
