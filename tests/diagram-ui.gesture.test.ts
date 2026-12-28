// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 6.3: drawing, moving, tapping and "tap twice and drag" on the table.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { diagramEdit, withTool, type DiagramEdit, type Tool } from '../src/core/diagram/edit'
import type { Diagram } from '../src/core/model'
import { createGestures, type Press } from '../src/ui/builder/gesture'
import { builderBounds, viewport } from '../src/ui/diagram/viewport'

const bounds = builderBounds({ arrows: [], strokes: [], markers: [] })
// 2 px per cm.
const view = viewport({ width: 420, height: 720 }, bounds)
const at = (x: number, y: number, pointerId = 1): Press => ({ pointerId, ...view.toScreen({ x, y }) })

function setup(tool: Tool, diagram?: Diagram) {
  let edit: DiagramEdit = withTool(diagramEdit(diagram), tool)
  let preview: Diagram | null = null
  const gestures = createGestures({
    edit: () => edit,
    change: (next) => (edit = next),
    preview: (next) => (preview = next),
    viewport: () => view,
  })
  const drag = (from: [number, number], to: [number, number]) => {
    gestures.down(at(...from))
    gestures.move(at(...to))
    gestures.up(at(...to))
  }
  const tap = (x: number, y: number) => {
    gestures.down(at(x, y))
    gestures.up(at(x, y))
  }
  return { gestures, drag, tap, edit: () => edit, preview: () => preview }
}

const one: Diagram = {
  arrows: [{ from: { x: 0, y: -100 }, to: { x: 0, y: 80 }, spin: [], bend: 0, both: false, times: 1, also: [] }],
  strokes: [],
  markers: [],
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('viewport', () => {
  it('shows at least the table with room behind it, player A at the bottom', () => {
    expect(bounds).toEqual({ left: -105, bottom: -180, right: 105, top: 180 })
    expect(view.scale).toBe(2)
    expect(view.toScreen({ x: 0, y: -180 })).toEqual({ x: 210, y: 720 })
    expect(view.toCm({ x: 0, y: 0 })).toEqual({ x: -105, y: 180 })
  })

  it('sees more than the bounds where the element is wider', () => {
    expect(viewport({ width: 840, height: 720 }, bounds).visible).toEqual({
      left: -210, bottom: -180, right: 210, top: 180,
    })
  })
})

describe('gestures', () => {
  it('draws an arrow from press to release, previews it and selects it', () => {
    const { gestures, edit, preview } = setup('arrow')
    gestures.down(at(-40, -150))
    gestures.move(at(50, 90))
    expect(preview()?.arrows).toHaveLength(1)
    expect(edit().diagram.arrows).toHaveLength(0)
    gestures.up(at(50, 90))
    expect(preview()).toBeNull()
    expect(edit().diagram.arrows[0]).toMatchObject({ from: { x: -40, y: -150 }, to: { x: 50, y: 90 }, n: 1 })
    expect(edit().selected).toEqual({ type: 'arrow', index: 0 })
  })

  it('asks for a stroke only after the time for a second tap', () => {
    const { tap, edit } = setup('stroke')
    tap(20, -100)
    expect(edit().placing).toBeNull()
    vi.advanceTimersByTime(300)
    expect(edit().placing).toEqual({ x: 20, y: -100 })
  })

  it.each(['select', 'arrow', 'stroke', 'delete'] as const)('tap twice and drag draws an arrow with %s', (tool) => {
    const { tap, drag, edit } = setup(tool, one)
    tap(40, -100)
    vi.advanceTimersByTime(100)
    drag([40, -100], [40, 60])
    vi.advanceTimersByTime(500)
    expect(edit().diagram.arrows).toHaveLength(2)
    expect(edit().placing).toBeNull()
    expect(edit().tool).toBe(tool)
  })

  it('counts two taps at one place as one', () => {
    const { tap, edit } = setup('delete', {
      ...one,
      arrows: [one.arrows[0]!, { ...one.arrows[0]!, from: { x: 3, y: -100 }, to: { x: 3, y: 80 } }],
    })
    tap(0, 0)
    tap(0, 0)
    vi.advanceTimersByTime(500)
    expect(edit().diagram.arrows).toHaveLength(1)
  })

  it('takes a far second press as a new gesture after the first tap', () => {
    const { tap, edit } = setup('delete', one)
    tap(0, 0)
    tap(80, 150)
    expect(edit().diagram.arrows).toHaveLength(0)
  })

  it('moves what is held in the select tool, an end by its grip', () => {
    const { drag, edit } = setup('select', one)
    drag([0, 0], [20, 0])
    expect(edit().diagram.arrows[0]).toMatchObject({ from: { x: 20, y: -100 }, to: { x: 20, y: 80 } })
    drag([20, 80], [50, 80])
    expect(edit().diagram.arrows[0]).toMatchObject({ from: { x: 20, y: -100 }, to: { x: 50, y: 80 } })
  })

  it('selects by a tap with the tool of that moment', () => {
    const { tap, edit } = setup('select', one)
    tap(0, 0)
    vi.advanceTimersByTime(300)
    expect(edit().selected).toEqual({ type: 'arrow', index: 0 })
  })

  it('draws nothing when the pointer is cancelled and ignores a second finger', () => {
    const { gestures, edit, preview } = setup('arrow')
    gestures.down(at(-40, -150))
    gestures.down(at(40, 40, 2))
    gestures.up(at(40, 40, 2))
    gestures.move(at(50, 90))
    gestures.cancel(at(50, 90))
    expect(preview()).toBeNull()
    expect(edit().diagram.arrows).toHaveLength(0)
  })

  it('forgets a waiting tap when disposed', () => {
    const { gestures, tap, edit } = setup('stroke')
    tap(20, -100)
    gestures.dispose()
    vi.advanceTimersByTime(500)
    expect(edit().placing).toBeNull()
  })
})
