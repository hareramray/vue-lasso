import { describe, expect, it } from 'vitest'
import {
  arrayDiff,
  arraysShallowEqual,
  behaviorFromModifiers,
  combineSelection,
} from '../src/core/selection'

const a = { id: 'a' }
const b = { id: 'b' }
const c = { id: 'c' }

describe('combineSelection', () => {
  it('replace', () => {
    expect(combineSelection([a, b], [c], 'replace')).toEqual([c])
  })

  it('add unions without duplicates, keeping base order first', () => {
    expect(combineSelection([a, b], [b, c], 'add')).toEqual([a, b, c])
  })

  it('toggle flips hit membership relative to base', () => {
    expect(combineSelection([a, b], [b, c], 'toggle')).toEqual([a, c])
  })

  it('subtract removes hits from base', () => {
    expect(combineSelection([a, b, c], [b], 'subtract')).toEqual([a, c])
  })

  it('works with primitive values', () => {
    expect(combineSelection(['1', '2'], ['2', '3'], 'toggle')).toEqual(['1', '3'])
  })
})

describe('behaviorFromModifiers', () => {
  const mods = (over: Partial<Record<'shift' | 'ctrl' | 'meta' | 'alt', boolean>>) => ({
    shift: false,
    ctrl: false,
    meta: false,
    alt: false,
    ...over,
  })

  it('maps modifiers with alt > ctrl/meta > shift precedence', () => {
    expect(behaviorFromModifiers(mods({}))).toBe('replace')
    expect(behaviorFromModifiers(mods({ shift: true }))).toBe('add')
    expect(behaviorFromModifiers(mods({ ctrl: true }))).toBe('toggle')
    expect(behaviorFromModifiers(mods({ meta: true }))).toBe('toggle')
    expect(behaviorFromModifiers(mods({ alt: true }))).toBe('subtract')
    expect(behaviorFromModifiers(mods({ alt: true, shift: true, ctrl: true }))).toBe('subtract')
    expect(behaviorFromModifiers(mods({ ctrl: true, shift: true }))).toBe('toggle')
  })
})

describe('array helpers', () => {
  it('arraysShallowEqual', () => {
    expect(arraysShallowEqual([a, b], [a, b])).toBe(true)
    expect(arraysShallowEqual([a, b], [b, a])).toBe(false)
    expect(arraysShallowEqual([a], [a, b])).toBe(false)
  })

  it('arrayDiff', () => {
    expect(arrayDiff([a, b, c], [b])).toEqual([a, c])
    expect(arrayDiff([], [a])).toEqual([])
  })
})
