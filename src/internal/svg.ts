import type { Point, Rect } from '../core/types'

const round = (n: number) => Math.round(n * 100) / 100

export function pointsToPathD(points: readonly Point[], close = true): string {
  if (!points.length) return ''
  let d = `M ${round(points[0].x)} ${round(points[0].y)}`
  for (let i = 1; i < points.length; i++) {
    d += ` L ${round(points[i].x)} ${round(points[i].y)}`
  }
  return close && points.length > 1 ? d + ' Z' : d
}

export function rectToPathD(r: Rect): string {
  return `M ${round(r.left)} ${round(r.top)} H ${round(r.right)} V ${round(r.bottom)} H ${round(r.left)} Z`
}
