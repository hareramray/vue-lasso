import { defineComponent, h, type PropType, type Ref } from 'vue'

export interface OverlaySource {
  active: Readonly<Ref<boolean>>
  pathD: Readonly<Ref<string>>
  size: Readonly<Ref<{ width: number; height: number }>>
}

/**
 * Internal: renders the lasso SVG. Kept as its own component so per-frame
 * path updates re-render only this tiny subtree, never the user's slot.
 */
export const LassoOverlay = defineComponent({
  name: 'LassoOverlay',
  props: {
    source: { type: Object as PropType<OverlaySource>, required: true },
  },
  setup(props) {
    return () => {
      const { active, pathD, size } = props.source
      if (!active.value || !pathD.value) return null
      const width = Math.max(size.value.width, 1)
      const height = Math.max(size.value.height, 1)
      return h(
        'svg',
        {
          class: 'lasso-overlay',
          width,
          height,
          viewBox: `0 0 ${width} ${height}`,
          'aria-hidden': 'true',
        },
        [h('path', { class: 'lasso-path', d: pathD.value, 'fill-rule': 'evenodd' })],
      )
    }
  },
})
