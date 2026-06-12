/** A point in content-space coordinates (px). */
export interface Point {
  x: number
  y: number
}

/** An axis-aligned rectangle in content-space coordinates (px). */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** Shape drawn by the pointer: freeform lasso path or marquee rectangle. */
export type LassoMode = 'lasso' | 'rect'

/**
 * How an item counts as "hit" by the drawn shape:
 * - `intersect` — any overlap selects (default, matches most UIs)
 * - `contain`   — the item must be fully inside the shape
 * - `center`    — the item's center point must be inside the shape
 */
export type HitMode = 'intersect' | 'contain' | 'center'

/** How a set of hits combines with the existing selection. */
export type SelectionBehavior = 'replace' | 'add' | 'toggle' | 'subtract'

/** Snapshot of keyboard modifiers from a pointer event. */
export interface ModifierState {
  shift: boolean
  ctrl: boolean
  meta: boolean
  alt: boolean
}
