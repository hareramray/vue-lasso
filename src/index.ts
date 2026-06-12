// Core math (also available standalone as `vue-lasso/core`)
export * from './core/index'

// Headless composables
export { usePointerLasso } from './composables/usePointerLasso'
export type {
  UsePointerLassoOptions,
  UsePointerLassoReturn,
  PointerLassoFrame,
  TouchMode,
} from './composables/usePointerLasso'
export { useLasso } from './composables/useLasso'
export type {
  UseLassoOptions,
  UseLassoReturn,
  LassoItem,
  LassoStartPayload,
  LassoChangePayload,
  LassoEndPayload,
  LassoItemClickPayload,
} from './composables/useLasso'

// Components & directive
export { LassoArea } from './components/LassoArea'
export { LassoImage } from './components/LassoImage'
export type {
  ImageLassoSelection,
  ImageLassoOutputOptions,
  ImageLassoChangePayload,
} from './components/LassoImage'
export { vLassoItem } from './directives/lassoItem'

// Image masking helpers (usable without the component)
export { createCutout, createMaskCanvas, cutoutBounds, pathToClipPath } from './image/mask'
export type { CutoutOptions, CutoutResult } from './image/mask'

// Styling
export { injectStyles } from './internal/styles'

// Plugin (default export): app.use(VueLasso)
export { default } from './plugin'
