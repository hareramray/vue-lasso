import { describe, expect, it } from 'vitest'
import {
  downsamplePoints,
  pointInPolygon,
  pointInRect,
  polygonBounds,
  polygonContainsRect,
  polygonIntersectsRect,
  rectContainsRect,
  rectFromPoints,
  rectsIntersect,
  scalePath,
  segmentsIntersect,
} from '../src/core/geometry'
import type { Point, Rect } from '../src/core/types'

const square: Point[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
]

// Concave L: left column (x 0–50) plus bottom band (y 150–200)
const lShape: Point[] = [
  { x: 0, y: 0 },
  { x: 50, y: 0 },
  { x: 50, y: 150 },
  { x: 200, y: 150 },
  { x: 200, y: 200 },
  { x: 0, y: 200 },
]

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({
  left,
  top,
  right,
  bottom,
})

describe('rect primitives', () => {
  it('normalizes rects from any two corners', () => {
    expect(rectFromPoints({ x: 50, y: 60 }, { x: 10, y: 20 })).toEqual(rect(10, 20, 50, 60))
  })

  it('point in rect', () => {
    expect(pointInRect({ x: 5, y: 5 }, rect(0, 0, 10, 10))).toBe(true)
    expect(pointInRect({ x: 11, y: 5 }, rect(0, 0, 10, 10))).toBe(false)
  })

  it('rect intersection and containment', () => {
    expect(rectsIntersect(rect(0, 0, 10, 10), rect(5, 5, 20, 20))).toBe(true)
    expect(rectsIntersect(rect(0, 0, 10, 10), rect(11, 11, 20, 20))).toBe(false)
    expect(rectContainsRect(rect(0, 0, 100, 100), rect(10, 10, 20, 20))).toBe(true)
    expect(rectContainsRect(rect(0, 0, 100, 100), rect(90, 90, 110, 95))).toBe(false)
  })
})

describe('pointInPolygon', () => {
  it('handles convex polygons', () => {
    expect(pointInPolygon({ x: 50, y: 50 }, square)).toBe(true)
    expect(pointInPolygon({ x: 150, y: 50 }, square)).toBe(false)
  })

  it('handles concave polygons', () => {
    expect(pointInPolygon({ x: 25, y: 75 }, lShape)).toBe(true) // left column
    expect(pointInPolygon({ x: 100, y: 175 }, lShape)).toBe(true) // bottom band
    expect(pointInPolygon({ x: 120, y: 50 }, lShape)).toBe(false) // the notch
  })

  it('uses even-odd semantics for self-intersecting paths (pentagram)', () => {
    const star: Point[] = [
      { x: 0, y: 100 },
      { x: -58.8, y: -80.9 },
      { x: 95.1, y: 30.9 },
      { x: -95.1, y: 30.9 },
      { x: 58.8, y: -80.9 },
    ]
    expect(pointInPolygon({ x: 0, y: 0 }, star)).toBe(false) // the hole
    expect(pointInPolygon({ x: 0, y: 80 }, star)).toBe(true) // top arm
  })
})

describe('segmentsIntersect', () => {
  const p = (x: number, y: number): Point => ({ x, y })

  it('detects proper crossings', () => {
    expect(segmentsIntersect(p(0, 0), p(10, 10), p(0, 10), p(10, 0))).toBe(true)
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(0, 5), p(10, 5))).toBe(false)
  })

  it('detects touching endpoints and collinear overlap', () => {
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(10, 0), p(20, 10))).toBe(true)
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(5, 0), p(15, 0))).toBe(true)
    expect(segmentsIntersect(p(0, 0), p(10, 0), p(11, 0), p(20, 0))).toBe(false)
  })
})

describe('polygonIntersectsRect', () => {
  it('rejects disjoint shapes even when bounding boxes overlap', () => {
    expect(polygonIntersectsRect(lShape, rect(100, 10, 180, 90))).toBe(false)
  })

  it('accepts polygon vertex inside the rect', () => {
    expect(polygonIntersectsRect(square, rect(90, 90, 200, 200))).toBe(true)
  })

  it('accepts rect fully inside the polygon', () => {
    expect(polygonIntersectsRect(square, rect(40, 40, 60, 60))).toBe(true)
  })

  it('accepts polygon fully inside the rect', () => {
    expect(polygonIntersectsRect(square, rect(-50, -50, 200, 200))).toBe(true)
  })

  it('accepts edge-only crossings (band slicing through a rect)', () => {
    const band: Point[] = [
      { x: 0, y: 40 },
      { x: 300, y: 40 },
      { x: 300, y: 60 },
      { x: 0, y: 60 },
    ]
    expect(polygonIntersectsRect(band, rect(100, 0, 200, 100))).toBe(true)
  })

  it('treats a two-point path as a segment (fast swipes)', () => {
    expect(
      polygonIntersectsRect([{ x: 0, y: 0 }, { x: 100, y: 100 }], rect(40, 40, 60, 60)),
    ).toBe(true)
    expect(
      polygonIntersectsRect([{ x: 0, y: 0 }, { x: 10, y: 0 }], rect(40, 40, 60, 60)),
    ).toBe(false)
  })
})

describe('polygonContainsRect', () => {
  it('accepts a rect fully inside', () => {
    expect(polygonContainsRect(square, rect(10, 10, 90, 90))).toBe(true)
  })

  it('rejects partial overlap', () => {
    expect(polygonContainsRect(square, rect(50, 50, 150, 60))).toBe(false)
  })

  it('rejects when a concave edge slices into the rect', () => {
    const poked: Point[] = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 200 },
      { x: 100, y: 100 }, // dips into the middle
      { x: 0, y: 200 },
    ]
    expect(polygonContainsRect(poked, rect(40, 40, 160, 140))).toBe(false)
  })
})

describe('path utilities', () => {
  it('computes polygon bounds', () => {
    expect(polygonBounds(lShape)).toEqual(rect(0, 0, 200, 200))
  })

  it('downsamples while keeping endpoints', () => {
    const pts = Array.from({ length: 11 }, (_, i) => ({ x: i, y: 0 }))
    const out = downsamplePoints(pts)
    expect(out.length).toBeLessThan(pts.length)
    expect(out[0]).toEqual({ x: 0, y: 0 })
    expect(out[out.length - 1]).toEqual({ x: 10, y: 0 })
  })

  it('scales paths', () => {
    expect(scalePath([{ x: 10, y: 20 }], 2, 0.5)).toEqual([{ x: 20, y: 10 }])
  })
})
