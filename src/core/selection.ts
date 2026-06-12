import type { ModifierState, SelectionBehavior } from './types'

/**
 * Combine the selection that existed before the gesture (`base`) with the
 * items currently hit by the shape, according to the behavior:
 * - `replace`  — hits become the selection
 * - `add`      — base ∪ hits
 * - `toggle`   — items in hits flip their membership relative to base
 * - `subtract` — base ∖ hits
 *
 * Values are compared by identity (`Set` semantics), so object items must be
 * stable references. Result order is deterministic: retained base items first,
 * then newly hit items in hit order.
 */
export function combineSelection<T>(base: readonly T[], hits: readonly T[], behavior: SelectionBehavior): T[] {
  switch (behavior) {
    case 'replace':
      return [...hits]
    case 'add': {
      const seen = new Set(base)
      const out = [...base]
      for (const h of hits) {
        if (!seen.has(h)) {
          seen.add(h)
          out.push(h)
        }
      }
      return out
    }
    case 'toggle': {
      const hitSet = new Set(hits)
      const baseSet = new Set(base)
      const out = base.filter((v) => !hitSet.has(v))
      for (const h of hits) {
        if (!baseSet.has(h)) out.push(h)
      }
      return out
    }
    case 'subtract': {
      const hitSet = new Set(hits)
      return base.filter((v) => !hitSet.has(v))
    }
  }
}

/** Alt → subtract, Ctrl/⌘ → toggle, Shift → add, none → replace. */
export function behaviorFromModifiers(mods: ModifierState): SelectionBehavior {
  if (mods.alt) return 'subtract'
  if (mods.ctrl || mods.meta) return 'toggle'
  if (mods.shift) return 'add'
  return 'replace'
}

export function arraysShallowEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/** Items present in `a` but not in `b`. */
export function arrayDiff<T>(a: readonly T[], b: readonly T[]): T[] {
  const inB = new Set(b)
  return a.filter((v) => !inB.has(v))
}
