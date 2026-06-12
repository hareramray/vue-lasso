import {
  computed,
  getCurrentInstance,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue'
import type { LassoMode, ModifierState, Point, Rect } from '../core/types'
import { distance, downsamplePoints, rectFromPoints } from '../core/geometry'
import { contentSizeOf, getContentPoint, isOnScrollbar, performAutoScroll } from '../internal/dom'
import { pointsToPathD, rectToPathD } from '../internal/svg'
import { ACTIVE_CLASS, IGNORE_SELECTOR } from '../internal/constants'

export type TouchMode = 'hold' | 'immediate' | 'none'

export interface PointerLassoFrame {
  /** Drawn path in container content space (rect mode: start + current corner). */
  points: readonly Point[]
  /** Normalized marquee rectangle (rect mode only, otherwise null). */
  rect: Rect | null
  /** Latest pointer event of the gesture. */
  event: PointerEvent
  modifiers: ModifierState
}

export interface UsePointerLassoOptions {
  mode?: MaybeRefOrGetter<LassoMode>
  disabled?: MaybeRefOrGetter<boolean>
  /** Pointer must travel this many px before the gesture becomes a lasso. @default 4 */
  dragThreshold?: number
  /** Minimum distance between recorded path points (px). @default 2 */
  minPointDistance?: number
  /** The path is downsampled whenever it exceeds this many points. @default 1024 */
  maxPoints?: number
  /**
   * Touch behavior: `hold` starts the lasso after a long-press so normal pan
   * scrolling keeps working; `immediate` starts on first movement (use in
   * non-scrolling UIs); `none` disables lasso for touch pointers.
   * @default 'hold'
   */
  touch?: MaybeRefOrGetter<TouchMode>
  /** Long-press duration for `touch: 'hold'` (ms). @default 300 */
  touchHoldMs?: number
  /** Scroll the container/window when dragging near an edge. @default true */
  autoScroll?: MaybeRefOrGetter<boolean>
  /** Edge zone size that triggers auto-scroll (px). @default 28 */
  autoScrollEdge?: number
  /** Maximum auto-scroll speed (px per frame). @default 22 */
  autoScrollSpeed?: number
  /** Clamp recorded points to the container's content box. @default true */
  clampToContent?: boolean
  /** Toggle the `lasso-active` class on the container directly. Components that
   * render the container themselves bind the class reactively instead. @default true */
  manageClass?: boolean
  /** Veto a gesture: return false to ignore the pointerdown. */
  shouldStart?: (event: PointerEvent) => boolean
  onStart?: (frame: PointerLassoFrame) => void
  /** Called at most once per animation frame while the shape changes. */
  onFrame?: (frame: PointerLassoFrame) => void
  /** Called after the gesture ends. `canceled` is true for Esc/pointercancel. */
  onEnd?: (frame: PointerLassoFrame, info: { canceled: boolean }) => void
  /**
   * Pointer released without ever crossing the drag threshold. `downEvent` is
   * the original pointerdown — use its target: pointer capture retargets the
   * up event to the container.
   */
  onTap?: (event: PointerEvent, downEvent: PointerEvent) => void
}

export interface UsePointerLassoReturn {
  /** True while a lasso/marquee is being drawn. */
  isActive: Readonly<Ref<boolean>>
  /** Live path in content space. */
  points: Readonly<ShallowRef<readonly Point[]>>
  /** Live marquee rect (rect mode). */
  selectionRect: Readonly<ShallowRef<Rect | null>>
  /** SVG path `d` for the current shape (empty string when idle). */
  pathD: ComputedRef<string>
  /** Container content size captured when the gesture started. */
  contentSize: Readonly<ShallowRef<{ width: number; height: number }>>
  /** Cancel the in-progress gesture (same as pressing Esc). */
  cancel: () => void
}

const TOUCH_HOLD_SLOP = 10

interface Session {
  pointerId: number
  pointerType: string
  downEvent: PointerEvent
  startClient: Point
  startContent: Point
  lastEvent: PointerEvent
  /** Gesture may begin: immediately for mouse/pen, after long-press for touch-hold. */
  armed: boolean
  /** Drag threshold crossed — the lasso is live. */
  started: boolean
  mode: LassoMode
  raf: number
  dirty: boolean
  holdTimer: number
  cleanups: (() => void)[]
}

function modifiersOf(e: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): ModifierState {
  return { shift: !!e.shiftKey, ctrl: !!e.ctrlKey, meta: !!e.metaKey, alt: !!e.altKey }
}

/**
 * Low-level headless engine: turns pointer gestures on a container element
 * into a content-space lasso path or marquee rectangle. No selection logic —
 * see `useLasso` for that, or build your own on top.
 */
export function usePointerLasso(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  options: UsePointerLassoOptions = {},
): UsePointerLassoReturn {
  const {
    dragThreshold = 4,
    minPointDistance = 2,
    maxPoints = 1024,
    touchHoldMs = 300,
    autoScrollEdge = 28,
    autoScrollSpeed = 22,
    clampToContent = true,
    manageClass = true,
  } = options

  const isActive = ref(false)
  const points = shallowRef<readonly Point[]>([])
  const selectionRect = shallowRef<Rect | null>(null)
  const contentSize = shallowRef({ width: 0, height: 0 })

  let container: HTMLElement | null = null
  let session: Session | null = null

  const pathD = computed(() => {
    const r = selectionRect.value
    if (r) return rectToPathD(r)
    return pointsToPathD(points.value)
  })

  function frame(): PointerLassoFrame {
    const e = session!.lastEvent
    return { points: points.value, rect: selectionRect.value, event: e, modifiers: modifiersOf(e) }
  }

  function onPointerDown(e: PointerEvent) {
    if (session || toValue(options.disabled)) return
    if (e.button !== 0) return
    if (!container) return
    const t = e.target as Element | null
    if (t && typeof t.closest === 'function' && t.closest(IGNORE_SELECTOR)) return
    if (isOnScrollbar(container, e.clientX, e.clientY)) return
    if (options.shouldStart && !options.shouldStart(e)) return

    const touchMode = toValue(options.touch) ?? 'hold'
    if (e.pointerType === 'touch' && touchMode === 'none') return
    beginSession(e, e.pointerType === 'touch' && touchMode === 'hold')
  }

  function beginSession(e: PointerEvent, holdRequired: boolean) {
    const cleanups: (() => void)[] = []
    const s: Session = (session = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      downEvent: e,
      startClient: { x: e.clientX, y: e.clientY },
      startContent: { x: 0, y: 0 },
      lastEvent: e,
      armed: !holdRequired,
      started: false,
      mode: 'lasso',
      raf: 0,
      dirty: false,
      holdTimer: 0,
      cleanups,
    })

    const add = (
      type: string,
      fn: EventListener,
      opts?: AddEventListenerOptions,
    ) => {
      window.addEventListener(type, fn, opts ?? { capture: true })
      cleanups.push(() => window.removeEventListener(type, fn, opts ?? { capture: true }))
    }
    add('pointermove', onPointerMove as EventListener)
    add('pointerup', onPointerUp as EventListener)
    add('pointercancel', onPointerCancel as EventListener)
    add('keydown', onKeyDown as EventListener)
    // Native image/text drag would steal the gesture mid-lasso.
    add('dragstart', ((ev: Event) => {
      if (session?.armed) ev.preventDefault()
    }) as EventListener)
    add('selectstart', ((ev: Event) => {
      if (session?.started) ev.preventDefault()
    }) as EventListener)

    if (e.pointerType === 'touch') {
      // Once armed, swallow touchmove so the browser never starts panning.
      // While waiting for the long-press, moves stay native so scroll works.
      add(
        'touchmove',
        ((ev: Event) => {
          if (session && (session.armed || session.started)) ev.preventDefault()
        }) as EventListener,
        { capture: true, passive: false },
      )
      add('contextmenu', ((ev: Event) => {
        if (session?.armed) ev.preventDefault()
      }) as EventListener)
      if (holdRequired) {
        s.holdTimer = window.setTimeout(() => {
          if (session === s && !s.armed && !s.started) {
            s.armed = true
            activate(s.lastEvent)
          }
        }, touchHoldMs)
      }
    }

    try {
      container?.setPointerCapture?.(e.pointerId)
    } catch {
      /* unsupported environments (tests, old browsers) */
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!session || e.pointerId !== session.pointerId) return
    session.lastEvent = e
    if (!session.armed) {
      // Waiting for long-press: real movement means the user wants to scroll.
      if (distance({ x: e.clientX, y: e.clientY }, session.startClient) > TOUCH_HOLD_SLOP) {
        teardown()
      }
      return
    }
    if (!session.started) {
      if (distance({ x: e.clientX, y: e.clientY }, session.startClient) < dragThreshold) return
      activate(e)
    }
    recordPoint(e)
  }

  function activate(e: PointerEvent) {
    if (!container || !session) return
    session.started = true
    session.mode = toValue(options.mode) ?? 'lasso'
    isActive.value = true
    contentSize.value = contentSizeOf(container)
    const p0 = getContentPoint(container, session.startClient.x, session.startClient.y, clampToContent)
    session.startContent = p0
    if (session.mode === 'lasso') {
      points.value = [p0]
    } else {
      selectionRect.value = rectFromPoints(p0, p0)
    }
    if (manageClass) container.classList.add(ACTIVE_CLASS)
    options.onStart?.(frame())
    recordPoint(e)
    session.raf = requestAnimationFrame(loop)
  }

  function recordPoint(e: PointerEvent) {
    if (!container || !session?.started) return
    const p = getContentPoint(container, e.clientX, e.clientY, clampToContent)
    if (session.mode === 'lasso') {
      const pts = points.value
      const last = pts[pts.length - 1]
      if (last && distance(last, p) < minPointDistance) return
      let next = [...pts, p]
      if (next.length > maxPoints) next = downsamplePoints(next)
      points.value = next
    } else {
      selectionRect.value = rectFromPoints(session.startContent, p)
    }
    session.dirty = true
  }

  function loop() {
    if (!session?.started) return
    const e = session.lastEvent
    if ((toValue(options.autoScroll) ?? true) && container) {
      if (performAutoScroll(container, e.clientX, e.clientY, autoScrollEdge, autoScrollSpeed)) {
        // Content moved under a stationary pointer — extend the path.
        recordPoint(e)
      }
    }
    if (session.dirty) {
      session.dirty = false
      options.onFrame?.(frame())
    }
    session.raf = requestAnimationFrame(loop)
  }

  function onPointerUp(e: PointerEvent) {
    if (!session || e.pointerId !== session.pointerId) return
    session.lastEvent = e
    if (session.started) {
      recordPoint(e)
      const f = frame()
      suppressNextClick()
      teardown()
      options.onEnd?.(f, { canceled: false })
    } else {
      const downEvent = session.downEvent
      teardown()
      options.onTap?.(e, downEvent)
    }
  }

  function onPointerCancel(e: PointerEvent) {
    if (!session || e.pointerId !== session.pointerId) return
    cancel()
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !session) return
    if (session.started) e.stopPropagation()
    cancel()
  }

  function cancel() {
    if (!session) return
    if (session.started) {
      const f = frame()
      suppressNextClick()
      teardown()
      options.onEnd?.(f, { canceled: true })
    } else {
      teardown()
    }
  }

  function teardown() {
    if (!session) return
    const s = session
    session = null
    window.clearTimeout(s.holdTimer)
    if (s.raf) cancelAnimationFrame(s.raf)
    for (const fn of s.cleanups.reverse()) fn()
    if (container) {
      if (manageClass) container.classList.remove(ACTIVE_CLASS)
      try {
        container.releasePointerCapture?.(s.pointerId)
      } catch {
        /* pointer already released */
      }
    }
    points.value = []
    selectionRect.value = null
    isActive.value = false
  }

  /** A click event fires right after pointerup; swallow it once after a drag. */
  function suppressNextClick() {
    if (typeof window === 'undefined') return
    const handler = (ce: Event) => {
      ce.stopPropagation()
      ce.preventDefault()
      off()
    }
    const off = () => {
      window.removeEventListener('click', handler, true)
      window.clearTimeout(timer)
    }
    window.addEventListener('click', handler, true)
    const timer = window.setTimeout(off, 150)
  }

  function setContainer(el: HTMLElement | null) {
    if (el === container) return
    if (container) {
      if (session) teardown()
      container.removeEventListener('pointerdown', onPointerDown)
    }
    container = el
    container?.addEventListener('pointerdown', onPointerDown)
  }

  watch(() => toValue(target) ?? null, setContainer, { immediate: true, flush: 'post' })
  // Template refs land in the post-flush phase; inside a component, sync at
  // mount so the engine is live as soon as the component is.
  if (getCurrentInstance()) {
    onMounted(() => setContainer(toValue(target) ?? null))
  }
  onScopeDispose(() => setContainer(null))

  return { isActive, points, selectionRect, pathD, contentSize, cancel }
}
