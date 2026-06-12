import {
  computed,
  defineComponent,
  h,
  onMounted,
  ref,
  shallowRef,
  watch,
  type PropType,
} from 'vue'
import type { HitMode, LassoMode } from '../core/types'
import { injectStyles } from '../internal/styles'
import { DEFAULT_ITEM_SELECTOR } from '../internal/constants'
import { useLasso, type LassoItem } from '../composables/useLasso'
import type { TouchMode } from '../composables/usePointerLasso'
import { LassoOverlay } from './LassoOverlay'

/**
 * Wrap any markup and lasso-select the elements inside it.
 *
 * ```html
 * <LassoArea v-model="selected">
 *   <div v-for="item in items" :key="item.id" v-lasso-item="item">…</div>
 * </LassoArea>
 * ```
 */
export const LassoArea = defineComponent({
  name: 'LassoArea',
  props: {
    modelValue: { type: Array as PropType<unknown[]>, default: undefined },
    mode: { type: String as PropType<LassoMode>, default: 'lasso' },
    hitMode: { type: String as PropType<HitMode>, default: 'intersect' },
    commit: { type: String as PropType<'live' | 'end'>, default: 'live' },
    disabled: { type: Boolean, default: false },
    itemSelector: { type: String, default: DEFAULT_ITEM_SELECTOR },
    items: { type: Function as PropType<() => LassoItem[]>, default: undefined },
    modifierKeys: { type: Boolean, default: true },
    clearOnClick: { type: Boolean, default: true },
    clickToSelect: { type: Boolean, default: true },
    dragThreshold: { type: Number, default: 4 },
    touch: { type: String as PropType<TouchMode>, default: 'hold' },
    touchHoldMs: { type: Number, default: 300 },
    autoScroll: { type: Boolean, default: true },
    autoScrollEdge: { type: Number, default: 28 },
    autoScrollSpeed: { type: Number, default: 22 },
    pointHitRadius: { type: Number, default: 6 },
    tag: { type: String, default: 'div' },
  },
  emits: {
    /* eslint-disable @typescript-eslint/no-unused-vars */
    'update:modelValue': (_selected: unknown[]) => true,
    start: (_payload: unknown) => true,
    change: (_payload: unknown) => true,
    end: (_payload: unknown) => true,
    'item-click': (_payload: unknown) => true,
    /* eslint-enable @typescript-eslint/no-unused-vars */
  },
  setup(props, { emit, slots, expose }) {
    const root = ref<HTMLElement | null>(null)
    const internal = shallowRef<unknown[]>(props.modelValue ?? [])
    watch(
      () => props.modelValue,
      (v) => {
        if (v !== undefined) internal.value = v
      },
    )
    const selected = computed({
      get: () => internal.value,
      set: (v: unknown[]) => {
        internal.value = v
        emit('update:modelValue', v)
      },
    })

    const lasso = useLasso(root, {
      selected,
      mode: () => props.mode,
      hitMode: () => props.hitMode,
      commit: () => props.commit,
      disabled: () => props.disabled,
      itemSelector: () => props.itemSelector,
      items: () => props.items?.(),
      modifierKeys: () => props.modifierKeys,
      clearOnClick: () => props.clearOnClick,
      clickToSelect: () => props.clickToSelect,
      dragThreshold: props.dragThreshold,
      touch: () => props.touch,
      touchHoldMs: props.touchHoldMs,
      autoScroll: () => props.autoScroll,
      autoScrollEdge: props.autoScrollEdge,
      autoScrollSpeed: props.autoScrollSpeed,
      pointHitRadius: props.pointHitRadius,
      // The component binds the active class reactively in render() — letting
      // the engine mutate classList would be wiped by Vue's class patching.
      manageClass: false,
      onStart: (p) => emit('start', p),
      onChange: (p) => emit('change', p),
      onEnd: (p) => emit('end', p),
      onItemClick: (p) => emit('item-click', p),
    })

    onMounted(injectStyles)

    expose({
      clear: lasso.clear,
      selectAll: lasso.selectAll,
      cancel: lasso.cancel,
      refresh: lasso.refresh,
      isSelecting: lasso.isSelecting,
      el: root,
    })

    const overlaySource = {
      active: lasso.isActive,
      pathD: lasso.pathD,
      size: lasso.contentSize,
    }

    return () =>
      h(
        props.tag,
        {
          ref: root,
          class: ['lasso-area', { 'lasso-active': lasso.isActive.value }],
        },
        [
          slots.default?.({ isSelecting: lasso.isActive.value, selected: internal.value }),
          h(LassoOverlay, { source: overlaySource }),
        ],
      )
  },
})
