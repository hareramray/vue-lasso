# Changelog

## 0.1.0

Initial release.

- `<LassoArea>` — freeform lasso & marquee-rectangle selection of DOM elements with `v-model`, three hit-test strategies (`intersect` / `contain` / `center`), Shift/Ctrl/Alt modifier keys, click-to-select, auto-scroll, Esc to cancel.
- `<LassoImage>` — Photoshop-style freehand image lasso: cut regions out of an image as canvas / Blob / data URL, CSS `clip-path` output, feather and invert options, rectangle crop mode.
- `v-lasso-item` directive for binding arbitrary values (objects, ids) to selectable elements.
- Headless composables: `useLasso` (selection engine) and `usePointerLasso` (low-level pointer → path engine).
- `vue-lasso/core` subpath export — pure geometry & selection math, no Vue dependency.
- Touch support with hold-to-lasso (does not break page scrolling), pen support.
- TypeScript, SSR/Nuxt-safe, zero runtime dependencies.
