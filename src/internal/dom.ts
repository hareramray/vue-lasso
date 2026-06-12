import type { Point, Rect } from '../core/types'

/**
 * Content-space origin of a container in client coordinates: the point that
 * content coordinate (0,0) currently maps to. Accounts for borders and scroll.
 */
function contentOrigin(container: HTMLElement): Point {
  const r = container.getBoundingClientRect()
  return {
    x: r.left + container.clientLeft - container.scrollLeft,
    y: r.top + container.clientTop - container.scrollTop,
  }
}

export function contentSizeOf(container: HTMLElement): { width: number; height: number } {
  return {
    width: Math.max(container.scrollWidth, container.clientWidth),
    height: Math.max(container.scrollHeight, container.clientHeight),
  }
}

/** Convert a client-space point to the container's content space. */
export function getContentPoint(
  container: HTMLElement,
  clientX: number,
  clientY: number,
  clamp = true,
): Point {
  const o = contentOrigin(container)
  let x = clientX - o.x
  let y = clientY - o.y
  if (clamp) {
    const size = contentSizeOf(container)
    x = Math.min(Math.max(x, 0), size.width)
    y = Math.min(Math.max(y, 0), size.height)
  }
  return { x, y }
}

/** Convert an element's client rect to the container's content space. */
export function getContentRect(container: HTMLElement, el: Element): Rect {
  const o = contentOrigin(container)
  const r = el.getBoundingClientRect()
  return { left: r.left - o.x, top: r.top - o.y, right: r.right - o.x, bottom: r.bottom - o.y }
}

function axisDelta(pos: number, min: number, max: number, edge: number, speed: number): number {
  if (max - min < edge * 3) return 0 // container too small for scroll zones
  if (pos < min + edge) return -speed * Math.min(1, (min + edge - pos) / edge)
  if (pos > max - edge) return speed * Math.min(1, (pos - (max - edge)) / edge)
  return 0
}

/**
 * Scroll the container (then the window for any remainder) when the pointer
 * is within `edge` px of a boundary. Returns true if anything scrolled.
 */
export function performAutoScroll(
  container: HTMLElement,
  clientX: number,
  clientY: number,
  edge: number,
  speed: number,
): boolean {
  const r = container.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const dx = axisDelta(clientX, Math.max(r.left, 0), Math.min(r.right, vw), edge, speed)
  const dy = axisDelta(clientY, Math.max(r.top, 0), Math.min(r.bottom, vh), edge, speed)
  if (!dx && !dy) return false

  const beforeX = container.scrollLeft
  const beforeY = container.scrollTop
  container.scrollLeft += dx
  container.scrollTop += dy
  let scrolled = container.scrollLeft !== beforeX || container.scrollTop !== beforeY

  const restX = dx - (container.scrollLeft - beforeX)
  const restY = dy - (container.scrollTop - beforeY)
  if (restX || restY) {
    const wx = window.scrollX
    const wy = window.scrollY
    window.scrollBy(restX, restY)
    scrolled = scrolled || window.scrollX !== wx || window.scrollY !== wy
  }
  return scrolled
}

/** True if the pointer landed on the container's own scrollbar area. */
export function isOnScrollbar(container: HTMLElement, clientX: number, clientY: number): boolean {
  const r = container.getBoundingClientRect()
  return (
    clientX > r.left + container.clientLeft + container.clientWidth ||
    clientY > r.top + container.clientTop + container.clientHeight
  )
}
