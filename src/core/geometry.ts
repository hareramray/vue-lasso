import type { Point, Rect } from './types'

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    right: Math.max(a.x, b.x),
    bottom: Math.max(a.y, b.y),
  }
}

export function rectCenter(r: Rect): Point {
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }
}

export function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top
}

export function rectContainsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  )
}

export function polygonBounds(points: readonly Point[]): Rect {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const p of points) {
    if (p.x < left) left = p.x
    if (p.x > right) right = p.x
    if (p.y < top) top = p.y
    if (p.y > bottom) bottom = p.y
  }
  return { left, top, right, bottom }
}

/**
 * Ray-casting point-in-polygon with even-odd semantics, so self-intersecting
 * lasso paths behave exactly like an SVG path filled with `fill-rule="evenodd"`.
 * The polygon is implicitly closed (last vertex connects back to the first).
 */
export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function orient(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return (
    Math.min(a.x, b.x) <= p.x &&
    p.x <= Math.max(a.x, b.x) &&
    Math.min(a.y, b.y) <= p.y &&
    p.y <= Math.max(a.y, b.y)
  )
}

/** Proper + degenerate (collinear/touching) segment intersection test. */
export function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d1 = orient(b1, b2, a1)
  const d2 = orient(b1, b2, a2)
  const d3 = orient(a1, a2, b1)
  const d4 = orient(a1, a2, b2)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true
  }
  if (d1 === 0 && onSegment(b1, b2, a1)) return true
  if (d2 === 0 && onSegment(b1, b2, a2)) return true
  if (d3 === 0 && onSegment(a1, a2, b1)) return true
  if (d4 === 0 && onSegment(a1, a2, b2)) return true
  return false
}

function rectCorners(r: Rect): [Point, Point, Point, Point] {
  return [
    { x: r.left, y: r.top },
    { x: r.right, y: r.top },
    { x: r.right, y: r.bottom },
    { x: r.left, y: r.bottom },
  ]
}

function rectEdges(r: Rect): [Point, Point][] {
  const [tl, tr, br, bl] = rectCorners(r)
  return [
    [tl, tr],
    [tr, br],
    [br, bl],
    [bl, tl],
  ]
}

/** True if the (implicitly closed) polygon overlaps the rectangle in any way. */
export function polygonIntersectsRect(polygon: readonly Point[], rect: Rect): boolean {
  if (polygon.length === 0) return false
  if (polygon.length === 1) return pointInRect(polygon[0], rect)
  if (!rectsIntersect(polygonBounds(polygon), rect)) return false
  for (const p of polygon) {
    if (pointInRect(p, rect)) return true
  }
  for (const c of rectCorners(rect)) {
    if (pointInPolygon(c, polygon)) return true
  }
  const edges = rectEdges(rect)
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    for (const [e1, e2] of edges) {
      if (segmentsIntersect(a, b, e1, e2)) return true
    }
  }
  return false
}

/** True if the rectangle lies entirely inside the (implicitly closed) polygon. */
export function polygonContainsRect(polygon: readonly Point[], rect: Rect): boolean {
  if (polygon.length < 3) return false
  for (const c of rectCorners(rect)) {
    if (!pointInPolygon(c, polygon)) return false
  }
  // A polygon edge slicing through the rect means part of the rect is outside,
  // even with all four corners inside (concave polygons).
  const edges = rectEdges(rect)
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    for (const [e1, e2] of edges) {
      if (segmentsIntersect(a, b, e1, e2)) return false
    }
  }
  return true
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** Halve the point count, always keeping the first and last points. */
export function downsamplePoints(points: readonly Point[]): Point[] {
  if (points.length <= 2) return [...points]
  const out: Point[] = []
  for (let i = 0; i < points.length; i += 2) out.push(points[i])
  if (out[out.length - 1] !== points[points.length - 1]) out.push(points[points.length - 1])
  return out
}

/** Scale a path, e.g. from displayed-image space to natural-image space. */
export function scalePath(points: readonly Point[], sx: number, sy: number): Point[] {
  return points.map((p) => ({ x: p.x * sx, y: p.y * sy }))
}
