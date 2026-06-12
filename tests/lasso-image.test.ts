import { describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import { LassoImage, type ImageLassoSelection } from '../src/components/LassoImage'
import { firePointer, mockContainerMetrics, mockElementRect, mountApp } from './helpers'

/**
 * Image displayed at 200×100, natural size 400×200 (2× scale both axes).
 */
function setup(props: Record<string, unknown> = {}) {
  const selections: ImageLassoSelection[] = []
  const cancels: unknown[] = []
  const { host, unmount } = mountApp(() =>
    h(LassoImage, {
      src: 'photo.png',
      onSelect: (sel: ImageLassoSelection) => selections.push(sel),
      onCancel: () => cancels.push(true),
      ...props,
    }),
  )
  const container = host.querySelector('.lasso-image') as HTMLElement
  const img = host.querySelector('img') as HTMLImageElement
  mockContainerMetrics(container, 200, 100)
  mockElementRect(container, { left: 0, top: 0, width: 200, height: 100 })
  mockElementRect(img, { left: 0, top: 0, width: 200, height: 100 })
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 400 })
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 200 })
  return { host, container, img, selections, cancels, unmount }
}

describe('LassoImage', () => {
  it('emits a selection with display path, scaled image path, bounds and clip-path', () => {
    const s = setup()
    firePointer(s.img, 'pointerdown', { x: 10, y: 10 })
    firePointer(window, 'pointermove', { x: 150, y: 10 })
    firePointer(window, 'pointermove', { x: 150, y: 80 })
    firePointer(window, 'pointermove', { x: 20, y: 80 })
    firePointer(window, 'pointerup', { x: 20, y: 80 })

    expect(s.selections).toHaveLength(1)
    const sel = s.selections[0]
    expect(sel.path.length).toBeGreaterThanOrEqual(3)
    expect(sel.path[0]).toEqual({ x: 10, y: 10 })
    expect(sel.imagePath[0]).toEqual({ x: 20, y: 20 }) // 2× scale
    expect(sel.imagePath[1]).toEqual({ x: 300, y: 20 })
    expect(sel.bounds).toEqual({ left: 20, top: 20, right: 300, bottom: 160 })
    expect(sel.clipPath).toContain('polygon(evenodd, ')
    expect(sel.clipPath).toContain('%')
    s.unmount()
  })

  it('keeps the drawn path visible after release and clears it on tap', async () => {
    const s = setup()
    firePointer(s.img, 'pointerdown', { x: 10, y: 10 })
    firePointer(window, 'pointermove', { x: 150, y: 10 })
    firePointer(window, 'pointermove', { x: 150, y: 80 })
    firePointer(window, 'pointerup', { x: 150, y: 80 })
    await nextTick()
    expect(s.host.querySelector('.lasso-overlay path')).not.toBeNull()

    firePointer(s.img, 'pointerdown', { x: 180, y: 90 })
    firePointer(window, 'pointerup', { x: 180, y: 90 })
    await nextTick()
    expect(s.host.querySelector('.lasso-overlay')).toBeNull()
    s.unmount()
  })

  it('converts rect mode gestures into a four-corner path', () => {
    const s = setup({ mode: 'rect' })
    firePointer(s.img, 'pointerdown', { x: 20, y: 10 })
    firePointer(window, 'pointermove', { x: 120, y: 60 })
    firePointer(window, 'pointerup', { x: 120, y: 60 })

    expect(s.selections).toHaveLength(1)
    expect(s.selections[0].path).toEqual([
      { x: 20, y: 10 },
      { x: 120, y: 10 },
      { x: 120, y: 60 },
      { x: 20, y: 60 },
    ])
    s.unmount()
  })

  it('treats degenerate paths as cancel', () => {
    const s = setup()
    firePointer(s.img, 'pointerdown', { x: 10, y: 10 })
    firePointer(window, 'pointermove', { x: 60, y: 10 })
    firePointer(window, 'pointerup', { x: 60, y: 10 })

    expect(s.selections).toHaveLength(0)
    expect(s.cancels).toHaveLength(1)
    s.unmount()
  })
})
