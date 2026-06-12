import type { Point, Rect } from '../core/types'
import { polygonBounds, scalePath } from '../core/geometry'

export interface CutoutOptions {
  /** Width the path coordinates were drawn at (defaults to natural width). */
  displayWidth?: number
  /** Height the path coordinates were drawn at (defaults to natural height). */
  displayHeight?: number
  /** Soft edge in natural-image pixels. @default 0 */
  feather?: number
  /** Keep everything *except* the drawn region. @default false */
  invert?: boolean
}

export interface CutoutResult {
  /** Canvas containing the masked pixels (transparent outside the path). */
  canvas: HTMLCanvasElement
  /** Region of the source image the canvas covers, in natural pixels. */
  bounds: Rect
}

type ImageSourceLike = HTMLImageElement | HTMLCanvasElement | ImageBitmap

function naturalSizeOf(source: ImageSourceLike): { width: number; height: number } {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight }
  }
  return { width: source.width, height: source.height }
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('[vue-lasso] Canvas 2D is not available in this environment')
  return [canvas, ctx]
}

function tracePath(ctx: CanvasRenderingContext2D, path: readonly Point[]) {
  ctx.beginPath()
  ctx.moveTo(path[0].x, path[0].y)
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y)
  ctx.closePath()
}

/** Clamp + integerize natural-space bounds, padded for the feather radius. */
export function cutoutBounds(
  naturalPath: readonly Point[],
  naturalWidth: number,
  naturalHeight: number,
  feather = 0,
): Rect {
  const pad = Math.ceil(feather * 2)
  const b = polygonBounds(naturalPath)
  return {
    left: Math.max(0, Math.floor(b.left - pad)),
    top: Math.max(0, Math.floor(b.top - pad)),
    right: Math.min(naturalWidth, Math.ceil(b.right + pad)),
    bottom: Math.min(naturalHeight, Math.ceil(b.bottom + pad)),
  }
}

/** White-on-transparent alpha mask of the path, optionally feathered. */
export function createMaskCanvas(
  width: number,
  height: number,
  path: readonly Point[],
  feather = 0,
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(width, height)
  if (path.length < 3) return canvas
  if (feather > 0 && 'filter' in ctx) ctx.filter = `blur(${feather}px)`
  tracePath(ctx, path)
  ctx.fillStyle = '#fff'
  // Even-odd matches both the on-screen SVG fill and the hit-testing math.
  ctx.fill('evenodd')
  return canvas
}

/**
 * Cut the region enclosed by `path` out of an image. The path may be in
 * displayed-image coordinates (pass `displayWidth`/`displayHeight`) or
 * directly in natural-image coordinates.
 */
export function createCutout(
  source: ImageSourceLike,
  path: readonly Point[],
  options: CutoutOptions = {},
): CutoutResult {
  if (path.length < 3) throw new Error('[vue-lasso] A cutout path needs at least 3 points')
  const natural = naturalSizeOf(source)
  const sx = options.displayWidth ? natural.width / options.displayWidth : 1
  const sy = options.displayHeight ? natural.height / options.displayHeight : 1
  const naturalPath = scalePath(path, sx, sy)
  const feather = options.feather ?? 0

  const bounds = options.invert
    ? { left: 0, top: 0, right: natural.width, bottom: natural.height }
    : cutoutBounds(naturalPath, natural.width, natural.height, feather)
  const width = bounds.right - bounds.left
  const height = bounds.bottom - bounds.top

  let mask = createMaskCanvas(
    width,
    height,
    naturalPath.map((p) => ({ x: p.x - bounds.left, y: p.y - bounds.top })),
    feather,
  )
  if (options.invert) {
    const [inverted, ictx] = makeCanvas(width, height)
    ictx.fillStyle = '#fff'
    ictx.fillRect(0, 0, width, height)
    ictx.globalCompositeOperation = 'destination-out'
    ictx.drawImage(mask, 0, 0)
    mask = inverted
  }

  const [canvas, ctx] = makeCanvas(width, height)
  ctx.drawImage(source, bounds.left, bounds.top, width, height, 0, 0, width, height)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  return { canvas, bounds }
}

/** CSS `polygon()` clip-path (percentages) for the drawn path. */
export function pathToClipPath(path: readonly Point[], width: number, height: number): string {
  if (!path.length || !width || !height) return 'none'
  const pts = path
    .map((p) => `${((p.x / width) * 100).toFixed(2)}% ${((p.y / height) * 100).toFixed(2)}%`)
    .join(', ')
  return `polygon(evenodd, ${pts})`
}
