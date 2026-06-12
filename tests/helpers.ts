import { createApp, type App } from 'vue'

export interface MockRectInit {
  left: number
  top: number
  width: number
  height: number
}

/** Stub layout geometry — happy-dom has no layout engine. */
export function mockElementRect(el: Element, r: MockRectInit): void {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: r.left,
      top: r.top,
      right: r.left + r.width,
      bottom: r.top + r.height,
      width: r.width,
      height: r.height,
      x: r.left,
      y: r.top,
      toJSON: () => ({}),
    }),
  })
}

export function mockContainerMetrics(el: Element, width: number, height: number): void {
  const props = {
    clientWidth: width,
    clientHeight: height,
    scrollWidth: width,
    scrollHeight: height,
    clientLeft: 0,
    clientTop: 0,
  }
  for (const [key, value] of Object.entries(props)) {
    Object.defineProperty(el, key, { configurable: true, value })
  }
}

export interface FirePointerInit {
  x: number
  y: number
  shiftKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  metaKey?: boolean
  pointerType?: string
}

export function firePointer(target: EventTarget, type: string, init: FirePointerInit): void {
  const Ctor: typeof MouseEvent =
    (globalThis as Record<string, unknown>).PointerEvent as typeof MouseEvent ?? MouseEvent
  const e = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: init.x,
    clientY: init.y,
    button: 0,
    buttons: 1,
    shiftKey: init.shiftKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    metaKey: init.metaKey ?? false,
  })
  if ((e as PointerEvent).pointerId === undefined) {
    Object.defineProperty(e, 'pointerId', { value: 1 })
  }
  if (!(e as PointerEvent).pointerType) {
    Object.defineProperty(e, 'pointerType', { value: init.pointerType ?? 'mouse' })
  }
  target.dispatchEvent(e)
}

export const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()))

export function mountApp(render: () => unknown): { host: HTMLElement; app: App; unmount: () => void } {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({ render })
  app.mount(host)
  return {
    host,
    app,
    unmount: () => {
      app.unmount()
      host.remove()
    },
  }
}
