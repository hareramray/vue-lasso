import { describe, expect, it } from 'vitest'
import { h, nextTick, withDirectives } from 'vue'
import { LassoArea } from '../src/components/LassoArea'
import { vLassoItem } from '../src/directives/lassoItem'
import type { LassoEndPayload, LassoItemClickPayload } from '../src/composables/useLasso'
import { firePointer, mockContainerMetrics, mockElementRect, mountApp, nextFrame } from './helpers'

interface Setup {
  host: HTMLElement
  container: HTMLElement
  updates: unknown[][]
  ends: LassoEndPayload[]
  clicks: LassoItemClickPayload[]
  unmount: () => void
}

/**
 * Container 300×300 at the client origin with three 90×90 items:
 *   a (10,10)  b (150,10)
 *   c (10,150)
 */
function setup(props: Record<string, unknown> = {}): Setup {
  const updates: unknown[][] = []
  const ends: LassoEndPayload[] = []
  const clicks: LassoItemClickPayload[] = []
  const { host, unmount } = mountApp(() =>
    h(
      LassoArea,
      {
        autoScroll: false,
        'onUpdate:modelValue': (v: unknown[]) => updates.push(v),
        onEnd: (p: unknown) => ends.push(p as LassoEndPayload),
        onItemClick: (p: unknown) => clicks.push(p as LassoItemClickPayload),
        ...props,
      },
      () => [
        h('div', { 'data-lasso-item': 'a', id: 'item-a' }),
        h('div', { 'data-lasso-item': 'b', id: 'item-b' }),
        h('div', { 'data-lasso-item': 'c', id: 'item-c' }),
      ],
    ),
  )
  const container = host.querySelector('.lasso-area') as HTMLElement
  mockContainerMetrics(container, 300, 300)
  mockElementRect(container, { left: 0, top: 0, width: 300, height: 300 })
  mockElementRect(host.querySelector('#item-a')!, { left: 10, top: 10, width: 90, height: 90 })
  mockElementRect(host.querySelector('#item-b')!, { left: 150, top: 10, width: 90, height: 90 })
  mockElementRect(host.querySelector('#item-c')!, { left: 10, top: 150, width: 90, height: 90 })
  return { host, container, updates, ends, clicks, unmount }
}

describe('LassoArea — marquee (rect mode)', () => {
  it('selects intersecting items and emits end', async () => {
    const s = setup({ mode: 'rect' })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 60, y: 60 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    firePointer(window, 'pointerup', { x: 120, y: 120 })

    expect(s.updates.at(-1)).toEqual(['a'])
    expect(s.ends).toHaveLength(1)
    expect(s.ends[0].canceled).toBe(false)
    expect(s.ends[0].selected).toEqual(['a'])
    expect(s.ends[0].added).toEqual(['a'])
    s.unmount()
  })

  it('renders the overlay while dragging and applies data-lasso-hit live', async () => {
    const s = setup({ mode: 'rect' })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    await nextFrame()
    await nextTick()

    expect(s.host.querySelector('.lasso-overlay path')).not.toBeNull()
    expect(s.host.querySelector('#item-a')!.hasAttribute('data-lasso-hit')).toBe(true)
    expect(s.host.querySelector('#item-b')!.hasAttribute('data-lasso-hit')).toBe(false)

    firePointer(window, 'pointerup', { x: 120, y: 120 })
    await nextTick()
    expect(s.host.querySelector('.lasso-overlay')).toBeNull()
    expect(s.host.querySelector('#item-a')!.hasAttribute('data-lasso-hit')).toBe(false)
    s.unmount()
  })

  it('respects commit="end"', async () => {
    const s = setup({ mode: 'rect', commit: 'end' })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    await nextFrame()
    expect(s.updates).toHaveLength(0)

    firePointer(window, 'pointerup', { x: 120, y: 120 })
    expect(s.updates.at(-1)).toEqual(['a'])
    s.unmount()
  })

  it('does nothing when disabled', () => {
    const s = setup({ mode: 'rect', disabled: true })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    firePointer(window, 'pointerup', { x: 120, y: 120 })
    expect(s.updates).toHaveLength(0)
    expect(s.ends).toHaveLength(0)
    s.unmount()
  })
})

describe('LassoArea — freeform lasso', () => {
  it('selects items whose center the lasso encloses', () => {
    const s = setup({ mode: 'lasso', hitMode: 'center' })
    // Trace a loop around item b (center 195,55)
    firePointer(s.container, 'pointerdown', { x: 140, y: 5 })
    firePointer(window, 'pointermove', { x: 250, y: 5 })
    firePointer(window, 'pointermove', { x: 250, y: 110 })
    firePointer(window, 'pointermove', { x: 140, y: 110 })
    firePointer(window, 'pointerup', { x: 140, y: 110 })

    expect(s.updates.at(-1)).toEqual(['b'])
    s.unmount()
  })

  it('contain mode requires items to be fully enclosed', () => {
    const s = setup({ mode: 'lasso', hitMode: 'contain' })
    // Loop around b with margin (b spans 150..240 × 10..100)
    firePointer(s.container, 'pointerdown', { x: 140, y: 2 })
    firePointer(window, 'pointermove', { x: 260, y: 2 })
    firePointer(window, 'pointermove', { x: 260, y: 120 })
    firePointer(window, 'pointermove', { x: 140, y: 120 })
    firePointer(window, 'pointerup', { x: 140, y: 120 })

    expect(s.updates.at(-1)).toEqual(['b'])
    s.unmount()
  })
})

describe('LassoArea — modifiers and cancel', () => {
  it('shift adds to the existing selection', () => {
    const s = setup({ mode: 'rect', modelValue: ['c'] })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5, shiftKey: true })
    firePointer(window, 'pointermove', { x: 120, y: 120, shiftKey: true })
    firePointer(window, 'pointerup', { x: 120, y: 120, shiftKey: true })
    expect(s.updates.at(-1)).toEqual(['c', 'a'])
    s.unmount()
  })

  it('ctrl toggles hits relative to the base selection', () => {
    const s = setup({ mode: 'rect', modelValue: ['a', 'b'] })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5, ctrlKey: true })
    firePointer(window, 'pointermove', { x: 120, y: 120, ctrlKey: true })
    firePointer(window, 'pointerup', { x: 120, y: 120, ctrlKey: true })
    expect(s.updates.at(-1)).toEqual(['b'])
    s.unmount()
  })

  it('escape cancels and restores the previous selection', async () => {
    const s = setup({ mode: 'rect' })
    firePointer(s.container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    await nextFrame() // live commit pushes ['a']
    expect(s.updates.at(-1)).toEqual(['a'])

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(s.updates.at(-1)).toEqual([])
    expect(s.ends.at(-1)?.canceled).toBe(true)
    s.unmount()
  })
})

describe('LassoArea — click behavior', () => {
  it('click selects a single item and emits item-click', () => {
    const s = setup()
    const itemA = s.host.querySelector('#item-a') as HTMLElement
    firePointer(itemA, 'pointerdown', { x: 50, y: 50 })
    firePointer(window, 'pointerup', { x: 51, y: 51 })

    expect(s.updates.at(-1)).toEqual(['a'])
    expect(s.clicks).toHaveLength(1)
    expect(s.clicks[0].value).toBe('a')
    s.unmount()
  })

  it('ctrl+click toggles a single item', () => {
    const s = setup({ modelValue: ['a', 'b'] })
    const itemA = s.host.querySelector('#item-a') as HTMLElement
    firePointer(itemA, 'pointerdown', { x: 50, y: 50, ctrlKey: true })
    firePointer(window, 'pointerup', { x: 50, y: 50, ctrlKey: true })
    expect(s.updates.at(-1)).toEqual(['b'])
    s.unmount()
  })

  it('click on empty space clears the selection', () => {
    const s = setup({ modelValue: ['a'] })
    firePointer(s.container, 'pointerdown', { x: 280, y: 280 })
    firePointer(window, 'pointerup', { x: 280, y: 280 })
    expect(s.updates.at(-1)).toEqual([])
    s.unmount()
  })
})

describe('LassoArea — v-lasso-item directive', () => {
  it('selects the bound value (object identity)', () => {
    const value = { id: 42 }
    const updates: unknown[][] = []
    const { host, unmount } = mountApp(() =>
      h(
        LassoArea,
        { mode: 'rect', autoScroll: false, 'onUpdate:modelValue': (v: unknown[]) => updates.push(v) },
        () => [withDirectives(h('div', { id: 'item-d' }), [[vLassoItem, value]])],
      ),
    )
    const container = host.querySelector('.lasso-area') as HTMLElement
    mockContainerMetrics(container, 300, 300)
    mockElementRect(container, { left: 0, top: 0, width: 300, height: 300 })
    mockElementRect(host.querySelector('#item-d')!, { left: 10, top: 10, width: 90, height: 90 })

    firePointer(container, 'pointerdown', { x: 5, y: 5 })
    firePointer(window, 'pointermove', { x: 120, y: 120 })
    firePointer(window, 'pointerup', { x: 120, y: 120 })

    expect(updates.at(-1)).toHaveLength(1)
    expect((updates.at(-1) as unknown[])[0]).toBe(value)
    unmount()
  })
})
