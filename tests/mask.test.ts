import { describe, expect, it } from 'vitest'
import { cutoutBounds, pathToClipPath } from '../src/image/mask'
import type { Point } from '../src/core/types'

const triangle: Point[] = [
  { x: 20, y: 20 },
  { x: 300, y: 20 },
  { x: 150, y: 160 },
]

describe('cutoutBounds', () => {
  it('integerizes and clamps to the image', () => {
    expect(cutoutBounds(triangle, 400, 200)).toEqual({ left: 20, top: 20, right: 300, bottom: 160 })
  })

  it('pads for feather and still clamps', () => {
    const b = cutoutBounds(triangle, 400, 200, 15)
    expect(b).toEqual({ left: 0, top: 0, right: 330, bottom: 190 })
  })

  it('clamps paths that exceed the image', () => {
    const b = cutoutBounds([{ x: -50, y: -50 }, { x: 500, y: 20 }, { x: 100, y: 300 }], 400, 200)
    expect(b).toEqual({ left: 0, top: 0, right: 400, bottom: 200 })
  })
})

describe('pathToClipPath', () => {
  it('produces a percentage polygon with even-odd fill', () => {
    const clip = pathToClipPath(triangle, 400, 200)
    expect(clip.startsWith('polygon(evenodd, ')).toBe(true)
    expect(clip).toContain('5.00% 10.00%') // 20/400, 20/200
    expect(clip).toContain('75.00% 10.00%')
  })

  it('returns none for degenerate input', () => {
    expect(pathToClipPath([], 400, 200)).toBe('none')
    expect(pathToClipPath(triangle, 0, 200)).toBe('none')
  })
})
