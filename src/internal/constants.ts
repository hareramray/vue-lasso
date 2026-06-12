/** Property key the `v-lasso-item` directive stores its bound value under. */
export const LASSO_VALUE_KEY = '__vueLassoValue'

/** Attribute marking an element as selectable (default item selector target). */
export const ITEM_ATTR = 'data-lasso-item'

/** Attribute toggled on items currently inside the drawn shape. */
export const HIT_ATTR = 'data-lasso-hit'

/** Class applied to the container while a lasso gesture is active. */
export const ACTIVE_CLASS = 'lasso-active'

export const DEFAULT_ITEM_SELECTOR = `[${ITEM_ATTR}]`

/** Elements a lasso gesture should never start from. */
export const IGNORE_SELECTOR =
  'input, textarea, select, button, a[href], [contenteditable=""], [contenteditable="true"], [data-lasso-ignore]'
