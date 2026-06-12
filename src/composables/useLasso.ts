import { ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import type { HitMode, Point } from '../core/types'
import {
  distance,
  pointInPolygon,
  pointInRect,
  polygonContainsRect,
  polygonIntersectsRect,
  rectCenter,
  rectContainsRect,
  rectsIntersect,
} from '../core/geometry'
import {
  arrayDiff,
  arraysShallowEqual,
  behaviorFromModifiers,
  combineSelection,
} from '../core/selection'
import { getContentPoint, getContentRect } from '../internal/dom'
import { DEFAULT_ITEM_SELECTOR, HIT_ATTR, ITEM_ATTR, LASSO_VALUE_KEY } from '../internal/constants'
import {
  usePointerLasso,
  type PointerLassoFrame,
  type UsePointerLassoOptions,
  type UsePointerLassoReturn,
} from './usePointerLasso'
import type { Rect } from '../core/types'

/** A selectable target: a value plus its content-space rect (or point). */
export interface LassoItem<T = unknown> {
  value: T
  rect?: Rect
  point?: Point
  /** When present, `data-lasso-hit` is toggled on it during the gesture. */
  el?: Element
}

export interface LassoStartPayload {
  event: PointerEvent
}

export interface LassoChangePayload<T = unknown> {
  selected: T[]
  /** Relative to the selection as it was when the gesture started. */
  added: T[]
  removed: T[]
  event: PointerEvent
}

export interface LassoEndPayload<T = unknown> extends LassoChangePayload<T> {
  canceled: boolean
}

export interface LassoItemClickPayload<T = unknown> {
  value: T
  selected: T[]
  event: PointerEvent
}

export interface UseLassoOptions<T = unknown>
  extends Omit<UsePointerLassoOptions, 'onStart' | 'onFrame' | 'onEnd' | 'onTap'> {
  /** Selection model. Provide your own ref or let the composable create one. */
  selected?: Ref<T[]>
  hitMode?: MaybeRefOrGetter<HitMode>
  /** `live` updates the model while dragging; `end` only on release. @default 'live' */
  commit?: MaybeRefOrGetter<'live' | 'end'>
  /** CSS selector for selectable elements inside the container. @default '[data-lasso-item]' */
  itemSelector?: MaybeRefOrGetter<string>
  /**
   * Custom item source (overrides DOM scanning) — supply content-space rects
   * or points for canvas/chart use cases. Re-invoked when a gesture starts.
   */
  items?: () => LassoItem<T>[] | undefined
  /** Hit radius for tapping point items (px). @default 6 */
  pointHitRadius?: number
  /** Shift=add, Ctrl/⌘=toggle, Alt=subtract. @default true */
  modifierKeys?: MaybeRefOrGetter<boolean>
  /** Clicking empty space (no modifiers) clears the selection. @default true */
  clearOnClick?: MaybeRefOrGetter<boolean>
  /** Clicking an item selects it (modifiers apply). @default true */
  clickToSelect?: MaybeRefOrGetter<boolean>
  onStart?: (payload: LassoStartPayload) => void
  onChange?: (payload: LassoChangePayload<T>) => void
  onEnd?: (payload: LassoEndPayload<T>) => void
  onItemClick?: (payload: LassoItemClickPayload<T>) => void
}

export interface UseLassoReturn<T = unknown> extends UsePointerLassoReturn {
  selected: Ref<T[]>
  /** Alias of `isActive`. */
  isSelecting: Readonly<Ref<boolean>>
  clear: () => void
  selectAll: () => void
  /** Re-measure item rects mid-gesture (after a layout change). */
  refresh: () => void
}

function readItemValue(el: Element): unknown {
  const bound = (el as unknown as Record<string, unknown>)[LASSO_VALUE_KEY]
  if (bound !== undefined) return bound
  const attr = el.getAttribute(ITEM_ATTR)
  return attr ? attr : el
}

/**
 * Headless lasso selection for a container element: scans selectable items
 * (or takes a custom item source), hit-tests them against the drawn shape and
 * maintains a selection model with file-manager-style modifier keys.
 */
export function useLasso<T = unknown>(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  options: UseLassoOptions<T> = {},
): UseLassoReturn<T> {
  const selected = options.selected ?? (ref<T[]>([]) as Ref<T[]>)

  let cachedItems: LassoItem<T>[] = []
  let baseSelection: T[] = []
  let lastEmitted: T[] | null = null
  let attributedEls = new Set<Element>()

  const isLive = () => (toValue(options.commit) ?? 'live') === 'live'
  const setSelected = (v: T[]) => {
    selected.value = v
  }

  function resolveItems(): LassoItem<T>[] {
    const custom = options.items?.()
    if (custom) return custom
    const container = toValue(target)
    if (!container) return []
    const selector = toValue(options.itemSelector) ?? DEFAULT_ITEM_SELECTOR
    const out: LassoItem<T>[] = []
    for (const el of container.querySelectorAll(selector)) {
      out.push({ value: readItemValue(el) as T, rect: getContentRect(container, el), el })
    }
    return out
  }

  function hitTest(frame: PointerLassoFrame): T[] {
    const out: T[] = []
    const rect = frame.rect
    const poly = frame.points as Point[]
    const mode = toValue(options.hitMode) ?? 'intersect'
    for (const item of cachedItems) {
      let hit = false
      if (item.point) {
        hit = rect ? pointInRect(item.point, rect) : pointInPolygon(item.point, poly)
      } else if (item.rect) {
        if (rect) {
          hit =
            mode === 'contain'
              ? rectContainsRect(rect, item.rect)
              : mode === 'center'
                ? pointInRect(rectCenter(item.rect), rect)
                : rectsIntersect(rect, item.rect)
        } else {
          hit =
            mode === 'contain'
              ? polygonContainsRect(poly, item.rect)
              : mode === 'center'
                ? pointInPolygon(rectCenter(item.rect), poly)
                : polygonIntersectsRect(poly, item.rect)
        }
      }
      if (hit) out.push(item.value)
    }
    return out
  }

  function applyHitAttrs(hits: T[]) {
    const hitSet = new Set(hits)
    const next = new Set<Element>()
    for (const item of cachedItems) {
      if (item.el && hitSet.has(item.value)) next.add(item.el)
    }
    for (const el of attributedEls) {
      if (!next.has(el)) el.removeAttribute(HIT_ATTR)
    }
    for (const el of next) {
      if (!attributedEls.has(el)) el.setAttribute(HIT_ATTR, '')
    }
    attributedEls = next
  }

  function clearHitAttrs() {
    for (const el of attributedEls) el.removeAttribute(HIT_ATTR)
    attributedEls = new Set()
  }

  function computeSelection(frame: PointerLassoFrame, hits: T[]): T[] {
    const behavior =
      (toValue(options.modifierKeys) ?? true) ? behaviorFromModifiers(frame.modifiers) : 'replace'
    return combineSelection(baseSelection, hits, behavior)
  }

  const engine = usePointerLasso(target, {
    mode: options.mode,
    disabled: options.disabled,
    dragThreshold: options.dragThreshold,
    minPointDistance: options.minPointDistance,
    maxPoints: options.maxPoints,
    touch: options.touch,
    touchHoldMs: options.touchHoldMs,
    autoScroll: options.autoScroll,
    autoScrollEdge: options.autoScrollEdge,
    autoScrollSpeed: options.autoScrollSpeed,
    clampToContent: options.clampToContent,
    manageClass: options.manageClass,
    shouldStart: options.shouldStart,

    onStart(frame) {
      cachedItems = resolveItems()
      baseSelection = [...selected.value]
      lastEmitted = null
      attributedEls = new Set()
      options.onStart?.({ event: frame.event })
    },

    onFrame(frame) {
      const hits = hitTest(frame)
      applyHitAttrs(hits)
      const sel = computeSelection(frame, hits)
      if (lastEmitted && arraysShallowEqual(sel, lastEmitted)) return
      lastEmitted = sel
      if (isLive()) setSelected(sel)
      options.onChange?.({
        selected: sel,
        added: arrayDiff(sel, baseSelection),
        removed: arrayDiff(baseSelection, sel),
        event: frame.event,
      })
    },

    onEnd(frame, { canceled }) {
      clearHitAttrs()
      if (canceled) {
        if (!arraysShallowEqual(selected.value, baseSelection)) setSelected(baseSelection)
        options.onEnd?.({
          selected: [...baseSelection],
          added: [],
          removed: [],
          canceled: true,
          event: frame.event,
        })
      } else {
        const sel = computeSelection(frame, hitTest(frame))
        if (!arraysShallowEqual(selected.value, sel)) setSelected(sel)
        options.onEnd?.({
          selected: sel,
          added: arrayDiff(sel, baseSelection),
          removed: arrayDiff(baseSelection, sel),
          canceled: false,
          event: frame.event,
        })
      }
      cachedItems = []
    },

    onTap(event, downEvent) {
      const container = toValue(target)
      if (!container) return
      const behavior =
        (toValue(options.modifierKeys) ?? true)
          ? behaviorFromModifiers({
              shift: event.shiftKey,
              ctrl: event.ctrlKey,
              meta: event.metaKey,
              alt: event.altKey,
            })
          : 'replace'

      let value: T | undefined
      let found = false
      const custom = options.items?.()
      if (custom) {
        const p = getContentPoint(container, downEvent.clientX, downEvent.clientY)
        const radius = options.pointHitRadius ?? 6
        for (let i = custom.length - 1; i >= 0; i--) {
          const it = custom[i]
          const tapped = it.rect
            ? pointInRect(p, it.rect)
            : it.point
              ? distance(it.point, p) <= radius
              : false
          if (tapped) {
            value = it.value
            found = true
            break
          }
        }
      } else {
        const t = downEvent.target as Element | null
        const selector = toValue(options.itemSelector) ?? DEFAULT_ITEM_SELECTOR
        const itemEl = t && typeof t.closest === 'function' ? t.closest(selector) : null
        if (itemEl && container.contains(itemEl)) {
          value = readItemValue(itemEl) as T
          found = true
        }
      }

      if (found && (toValue(options.clickToSelect) ?? true)) {
        const sel = combineSelection(selected.value, [value as T], behavior)
        if (!arraysShallowEqual(selected.value, sel)) setSelected(sel)
        options.onItemClick?.({ value: value as T, selected: sel, event })
      } else if (
        !found &&
        behavior === 'replace' &&
        (toValue(options.clearOnClick) ?? true) &&
        selected.value.length
      ) {
        setSelected([])
      }
    },
  })

  return {
    ...engine,
    selected,
    isSelecting: engine.isActive,
    clear: () => setSelected([]),
    selectAll: () => setSelected(resolveItems().map((i) => i.value)),
    refresh: () => {
      if (engine.isActive.value) cachedItems = resolveItems()
    },
  }
}
