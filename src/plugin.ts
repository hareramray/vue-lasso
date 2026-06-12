import type { App } from 'vue'
import { LassoArea } from './components/LassoArea'
import { LassoImage } from './components/LassoImage'
import { vLassoItem } from './directives/lassoItem'

/**
 * Global registration: `<LassoArea>`, `<LassoImage>` and `v-lasso-item`.
 *
 * ```ts
 * import VueLasso from 'vue-lasso'
 * app.use(VueLasso)
 * ```
 *
 * Everything is also available as named exports for local registration.
 */
const VueLasso = {
  install(app: App) {
    app.component('LassoArea', LassoArea)
    app.component('LassoImage', LassoImage)
    app.directive('lasso-item', vLassoItem)
  },
}

export default VueLasso
