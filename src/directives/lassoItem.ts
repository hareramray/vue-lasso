import type { ObjectDirective } from 'vue'
import { ITEM_ATTR, LASSO_VALUE_KEY } from '../internal/constants'

/**
 * Marks an element as lasso-selectable and binds an arbitrary value to it:
 *
 * ```html
 * <div v-for="item in items" :key="item.id" v-lasso-item="item">…</div>
 * ```
 *
 * Without a bound value the element falls back to its `data-lasso-item`
 * attribute string, or the element itself.
 */
export const vLassoItem: ObjectDirective<HTMLElement, unknown> = {
  mounted(el, binding) {
    if (!el.hasAttribute(ITEM_ATTR)) el.setAttribute(ITEM_ATTR, '')
    if (binding.value !== undefined) {
      ;(el as unknown as Record<string, unknown>)[LASSO_VALUE_KEY] = binding.value
    }
  },
  updated(el, binding) {
    if (binding.value !== undefined) {
      ;(el as unknown as Record<string, unknown>)[LASSO_VALUE_KEY] = binding.value
    }
  },
  unmounted(el) {
    delete (el as unknown as Record<string, unknown>)[LASSO_VALUE_KEY]
  },
  // Keep server-rendered markup identical to the client render (Nuxt).
  getSSRProps() {
    return { [ITEM_ATTR]: '' }
  },
}
