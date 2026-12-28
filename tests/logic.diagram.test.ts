// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 4.5 and 6.3: geometry, editing, mirroring, the flying ball.
import { describe, expect, it } from 'vitest'
import { withBalls } from '@/core/balls'
import { ballFlight, BALL_PAUSE_MILLIS } from '@/core/diagram/ballFlight'
import * as E from '@/core/diagram/edit'
import { arrowPath, ballLabel, numberSpots, pointAt, viewBounds } from '@/core/diagram/geometry'
import { mirrored, swappedHands } from '@/core/diagram/mirror'
import type { Arrow, Diagram } from '@/core/model'

const arrow = (x1: number, y1: number, x2: number, y2: number, extra: Partial<Arrow> = {}): Arrow =>
  ({ from: { x: x1, y: y1 }, to: { x: x2, y: y2 }, spin: [], bend: 0, both: false, times: 1, also: [], ...extra })
const up = arrow(0, -100, 0, 100)
const draw = (edit: E.DiagramEdit, x = 0) => E.addArrow(edit, { x, y: -100 }, { x, y: 100 })
const two = draw(draw(E.diagramEdit()), 20)
const labels = (edit: E.DiagramEdit) => edit.diagram.arrows.map(ballLabel)

describe('geometry', () => {
  it('bends to the left of the direction of flight', () => {
    expect(pointAt(arrowPath({ ...up, bend: 50 }), 0.5)).toEqual({ x: -50, y: 0 })
    expect(pointAt(arrowPath(arrow(0, 100, 0, -100, { bend: 50 })), 0.5)).toEqual({ x: 50, y: 0 })
  })

  it('shows the table and grows around what is beside it', () => {
    expect(viewBounds(E.emptyDiagram())).toEqual({ left: -100, bottom: -165, right: 100, top: 165 })
    const wide = { ...E.emptyDiagram(), arrows: [arrow(0, -300, 0, 300, { bend: 100 })] }
    expect(viewBounds(wide).right).toBe(320)
  })

  it('puts the number left of the head without covering another', () => {
    const spots = numberSpots({ ...E.emptyDiagram(), arrows: [{ ...up, n: 1 }, { ...up, n: 2 }] })
    expect([Math.round(spots[0]!.x), Math.round(spots[0]!.y)]).toEqual([-15, 94])
    expect(Math.hypot(spots[0]!.x - spots[1]!.x, spots[0]!.y - spots[1]!.y)).toBeGreaterThanOrEqual(19)
  })

  it('labels the balls of an arrow', () => {
    expect(ballLabel(withBalls(up, [1, 3, 4]))).toBe('1, 3–4')
    expect(ballLabel({ ...up, times: 3 })).toBe('3×')
    expect(ballLabel(up)).toBeNull()
  })
})

describe('editing', () => {
  it('snaps, numbers, selects and limits', () => {
    const edit = E.addArrow(E.diagramEdit(), { x: -41, y: -152 }, { x: 900, y: 900 })
    expect(edit.diagram.arrows[0]).toMatchObject({ from: { x: -40, y: -150 }, to: { x: 250, y: 400 }, n: 1 })
    expect(edit.selected).toEqual({ type: 'arrow', index: 0 })
    const start = E.diagramEdit()
    expect(E.addArrow(start, { x: 10, y: 10 }, { x: 11, y: 9 })).toBe(start)
    let full = start
    for (let i = 0; i < 60; i++) full = draw(full, i)
    expect(full.diagram.arrows).toHaveLength(50)
  })

  it('renumbers for repeats, chosen numbers and deletions', () => {
    const times = E.changeArrow(two, 0, (a) => ({ ...a, times: 2 }))
    expect(labels(times)).toEqual(['1–2', '3'])
    const chosen = E.changeArrow(draw(two, 40), 0, (a) => withBalls(a, [1, 3]))
    expect(labels(chosen)).toEqual(['1, 3', '2', '4'])
    expect(labels(E.deleteItem(chosen, { type: 'arrow', index: 1 }))).toEqual(['1–2', '3'])
    expect(labels(E.withNumbers(times, false))).toEqual(['2×', null])
  })

  it('keeps an arrow straight when moved as a whole and as it was when dropped on itself', () => {
    const one = draw(E.diagramEdit())
    const movedEdit = E.move(one, { type: 'arrow', index: 0 }, 'whole', { x: 12, y: -400 })
    expect(movedEdit.diagram.arrows[0]).toMatchObject({ from: { x: 10, y: -400 }, to: { x: 10, y: -200 } })
    expect(E.move(one, { type: 'arrow', index: 0 }, 'to', { x: 0, y: -200 })).toBe(one)
    expect(E.move(one, { type: 'arrow', index: 0 }, 'whole', { x: 1, y: -1 })).toBe(one)
  })

  it('undoes and redoes', () => {
    let edit = E.diagramEdit()
    for (let i = 0; i < 50; i++) edit = draw(edit, i * 5)
    for (let i = 0; i < 50; i++) edit = E.undo(edit)
    expect(E.editResult(edit)).toBeUndefined()
    for (let i = 0; i < 50; i++) edit = E.redo(edit)
    expect(edit.diagram.arrows).toHaveLength(50)
    expect(E.canRedo(draw(E.undo(two), 40))).toBe(false)
  })

  it('replaces top and back spin', () => {
    let edit = E.toggleSpin(E.toggleSpin(draw(E.diagramEdit()), 0, 'side'), 0, 'top')
    expect(edit.diagram.arrows[0]!.spin).toEqual(['top', 'side'])
    edit = E.toggleSpin(edit, 0, 'back')
    expect(edit.diagram.arrows[0]!.spin).toEqual(['back', 'side'])
  })

  it('places, finds and keeps strokes visible', () => {
    const visible = { left: -105, bottom: -180, right: 105, top: 180 }
    const edit = E.addStroke(E.placeAt(E.diagramEdit(), { x: -300, y: 300 }, visible), 'bh')
    expect(edit.diagram.strokes).toEqual([{ pos: { x: -85, y: 170 }, hand: 'bh' }])
    expect(E.itemAt(edit.diagram, { x: -70, y: 175 }, 8)).toEqual({ type: 'stroke', index: 0 })
    expect(E.itemAt(two.diagram, { x: 18, y: 30 }, 8)).toEqual({ type: 'arrow', index: 1 })
    expect(E.gripAt(two.diagram, 0, { x: 1, y: -95 }, 8)).toBe('from')
  })

  it('turns the words of old arrows into loose strokes', () => {
    const old: Diagram = { ...E.emptyDiagram(), arrows: [{ ...up, hand: 'fh', stroke: 'topspin' }] }
    const loose = E.withLooseStrokes(old)
    expect(loose.arrows).toEqual([up])
    expect(loose.strokes).toEqual([{ pos: { x: 0, y: -64 }, hand: 'fh', stroke: 'topspin' }])
  })
})

describe('mirroring', () => {
  it('turns only the half of a left-handed player', () => {
    const diagram = { ...E.emptyDiagram(), arrows: [arrow(-40, -150, 50, 90, { bend: 20 })] }
    expect(mirrored(diagram, { leftA: true, leftB: false }).arrows[0])
      .toEqual(arrow(40, -150, 50, 90, { bend: -20 }))
    expect(mirrored(diagram, { leftA: false, leftB: true }).arrows[0])
      .toEqual(arrow(-40, -150, -50, 90, { bend: 20 }))
    expect(swappedHands({ leftA: true, leftB: false })).toEqual({ leftA: false, leftB: true })
  })
})

describe('ball flight', () => {
  const there = arrow(-40, -140, -40, 140)
  const back = arrow(40, 140, 40, -140)
  const flight = (...arrows: Arrow[]) => ballFlight({ ...E.emptyDiagram(), arrows })

  it('flies along the arrows with a pause', () => {
    const f = flight(there, back)
    expect(f.ballAt(400)).toEqual({ x: -40, y: 0 })
    expect(f.ballAt(925)).toEqual({ x: 0, y: 140 })
    expect(f.ballAt(1850 + 100)).toBeNull()
    expect(f.ballAt(1850 + BALL_PAUSE_MILLIS)).toEqual(f.ballAt(0))
  })

  it('follows repeats, numbers and two heads', () => {
    expect(flight({ ...there, times: 2 }).duration).toBe(2400)
    expect(flight({ ...there, n: 2 }, { ...back, n: 1 }).ballAt(0)).toEqual({ x: 40, y: 140 })
    expect(flight({ ...there, both: true }).ballAt(1200)).toEqual({ x: -40, y: 0 })
    expect(flight().ballAt(500)).toBeNull()
  })
})
