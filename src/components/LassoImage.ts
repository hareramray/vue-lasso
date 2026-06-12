import {
  computed,
  defineComponent,
  h,
  onMounted,
  ref,
  shallowRef,
  type PropType,
} from 'vue'
import type { LassoMode, Point, Rect } from '../core/types'
import { scalePath } from '../core/geometry'
import { injectStyles } from '../internal/styles'
import { pointsToPathD } from '../internal/svg'
import { usePointerLasso, type PointerLassoFrame, type TouchMode } from '../composables/usePointerLasso'
import { createCutout, createMaskCanvas, cutoutBounds, pathToClipPath } from '../image/mask'
import { LassoOverlay } from './LassoOverlay'

export interface ImageLassoOutputOptions {
  /** Soft edge in natural-image pixels (overrides the `feather` prop). */
  feather?: number
  /** Keep everything *except* the drawn region. */
  invert?: boolean
}

/** Emitted by `<LassoImage>` when a region has been drawn. All canvas work is lazy. */
export interface ImageLassoSelection {
  /** The drawn path in displayed-image coordinates. */
  path: Point[]
  /** The path scaled to natural-image (pixel) coordinates. */
  imagePath: Point[]
  /** Natural-pixel region a cutout will cover. */
  bounds: Rect
  /** CSS `polygon()` usable as `clip-path` on any element showing this image. */
  clipPath: string
  /** Canvas with the region's pixels, transparent elsewhere, cropped to `bounds`. */
  toCanvas(options?: ImageLassoOutputOptions): HTMLCanvasElement
  /** White-on-transparent alpha mask at natural resolution. */
  toMaskCanvas(options?: ImageLassoOutputOptions): HTMLCanvasElement
  toDataURL(options?: ImageLassoOutputOptions & { type?: string; quality?: number }): string
  /** Rejects on tainted canvases — serve cross-origin images with CORS headers. */
  toBlob(options?: ImageLassoOutputOptions & { type?: string; quality?: number }): Promise<Blob>
}

export interface ImageLassoChangePayload {
  path: Point[]
  event: PointerEvent
}

function pathOfFrame(frame: PointerLassoFrame): Point[] {
  const r = frame.rect
  if (r) {
    return [
      { x: r.left, y: r.top },
      { x: r.right, y: r.top },
      { x: r.right, y: r.bottom },
      { x: r.left, y: r.bottom },
    ]
  }
  return [...frame.points]
}

/**
 * Photoshop-style freehand lasso over an image: draw a region, get the pixels.
 *
 * ```html
 * <LassoImage src="/photo.jpg" @select="s => preview = s.toDataURL()" />
 * ```
 */
export const LassoImage = defineComponent({
  name: 'LassoImage',
  props: {
    src: { type: String, required: true },
    alt: { type: String, default: '' },
    crossorigin: { type: String as PropType<'anonymous' | 'use-credentials'>, default: undefined },
    mode: { type: String as PropType<LassoMode>, default: 'lasso' },
    /** Default soft edge for cutouts, in natural-image pixels. */
    feather: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
    /** Keep showing the drawn path until the next gesture / tap / clear(). */
    keepSelection: { type: Boolean, default: true },
    dragThreshold: { type: Number, default: 2 },
    minPointDistance: { type: Number, default: 2 },
    touch: { type: String as PropType<TouchMode>, default: 'hold' },
    touchHoldMs: { type: Number, default: 300 },
  },
  emits: {
    /* eslint-disable @typescript-eslint/no-unused-vars */
    select: (_selection: ImageLassoSelection) => true,
    change: (_payload: ImageLassoChangePayload) => true,
    start: (_payload: { event: PointerEvent }) => true,
    cancel: () => true,
    load: (_event: Event) => true,
    error: (_event: Event) => true,
    /* eslint-enable @typescript-eslint/no-unused-vars */
  },
  setup(props, { emit, slots, expose }) {
    const root = ref<HTMLElement | null>(null)
    const img = ref<HTMLImageElement | null>(null)
    const persistedD = shallowRef('')
    const persistedSize = shallowRef({ width: 0, height: 0 })
    const hasSelection = computed(() => persistedD.value !== '')

    function buildSelection(path: Point[]): ImageLassoSelection | null {
      const el = img.value
      if (!el) return null
      const rect = el.getBoundingClientRect()
      const dispW = rect.width || el.naturalWidth || 1
      const dispH = rect.height || el.naturalHeight || 1
      const nw = el.naturalWidth || dispW
      const nh = el.naturalHeight || dispH
      const imagePath = scalePath(path, nw / dispW, nh / dispH)

      const toCanvas = (o?: ImageLassoOutputOptions) =>
        createCutout(el, imagePath, {
          feather: o?.feather ?? props.feather,
          invert: o?.invert ?? false,
        }).canvas

      return {
        path,
        imagePath,
        bounds: cutoutBounds(imagePath, nw, nh, props.feather),
        clipPath: pathToClipPath(path, dispW, dispH),
        toCanvas,
        toMaskCanvas: (o) => createMaskCanvas(nw, nh, imagePath, o?.feather ?? props.feather),
        toDataURL: (o) => toCanvas(o).toDataURL(o?.type ?? 'image/png', o?.quality),
        toBlob: (o) =>
          new Promise<Blob>((resolve, reject) => {
            try {
              toCanvas(o).toBlob(
                (b) =>
                  b
                    ? resolve(b)
                    : reject(new Error('[vue-lasso] toBlob produced no data (tainted canvas?)')),
                o?.type ?? 'image/png',
                o?.quality,
              )
            } catch (err) {
              reject(err)
            }
          }),
      }
    }

    const engine = usePointerLasso(root, {
      mode: () => props.mode,
      disabled: () => props.disabled,
      dragThreshold: props.dragThreshold,
      minPointDistance: props.minPointDistance,
      touch: () => props.touch,
      touchHoldMs: props.touchHoldMs,
      autoScroll: false,
      manageClass: false,
      onStart: (f) => {
        persistedD.value = ''
        emit('start', { event: f.event })
      },
      onFrame: (f) => emit('change', { path: pathOfFrame(f), event: f.event }),
      onEnd: (f, { canceled }) => {
        if (canceled) {
          emit('cancel')
          return
        }
        const path = pathOfFrame(f)
        const selection = path.length >= 3 ? buildSelection(path) : null
        if (!selection) {
          emit('cancel')
          return
        }
        if (props.keepSelection) {
          persistedD.value = pointsToPathD(path)
          persistedSize.value = { ...engine.contentSize.value }
        }
        emit('select', selection)
      },
      onTap: () => {
        if (persistedD.value) persistedD.value = ''
      },
    })

    onMounted(injectStyles)

    expose({
      clear: () => {
        persistedD.value = ''
      },
      cancel: engine.cancel,
      isActive: engine.isActive,
      hasSelection,
    })

    const overlaySource = {
      active: computed(() => engine.isActive.value || hasSelection.value),
      pathD: computed(() => (engine.isActive.value ? engine.pathD.value : persistedD.value)),
      size: computed(() => (engine.isActive.value ? engine.contentSize.value : persistedSize.value)),
    }

    return () =>
      h(
        'div',
        { ref: root, class: ['lasso-image', { 'lasso-active': engine.isActive.value }] },
        [
          h('img', {
            ref: img,
            src: props.src,
            alt: props.alt,
            crossorigin: props.crossorigin,
            draggable: false,
            onLoad: (e: Event) => emit('load', e),
            onError: (e: Event) => emit('error', e),
          }),
          h(LassoOverlay, { source: overlaySource }),
          slots.default?.({ isActive: engine.isActive.value, hasSelection: hasSelection.value }),
        ],
      )
  },
})
