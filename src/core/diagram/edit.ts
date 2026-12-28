// SPDX-License-Identifier: GPL-3.0-or-later
// The drawing while it is edited (SPEC 6.3). Every change gives a new value; one that changes nothing gives the same
// one, so it is no undo step. All points are kept in the range of SPEC 4.5.
import { balls, LAST_BALL, withBalls } from '../balls'
import type { Arrow, Diagram, Hand, Point, Spin, Stroke, StrokeLabel } from '../model'
import { SPINS } from '../model'
import { arrowPath, distance, distanceToPath, labelSpot, numberSpots, pointToVec } from './geometry'
import type { Bounds, Vec } from './geometry'

export type Tool = 'select' | 'arrow' | 'stroke' | 'delete'
export interface DiagramItem { type: 'arrow' | 'marker' | 'stroke'; index: number }
/** Where an arrow is held while it is moved. */
export type Grip = 'whole' | 'from' | 'to'

export interface DiagramEdit {
  diagram: Diagram
  tool: Tool
  snap: boolean
  selected: DiagramItem | null
  past: readonly Diagram[]
  future: readonly Diagram[]
  /** where a stroke waits to be chosen; nothing is drawn yet */
  placing: Point | null
  /** the arrows carry ball numbers in the order they were drawn */
  numbered: boolean
}

const GRID = 5
const HISTORY = 100
type Range = [number, number]
// The limits of SPEC 4.5 and 4.9. The validator checks them again when the exercise is saved.
const X: Range = [-250, 250]
const Y: Range = [-400, 400]
const MAX_ITEMS = 50
// Half the box of a stroke in centimetres, for its widest words.
const STROKE_HALF_WIDTH = 18
const STROKE_HALF_HEIGHT = 9

export const emptyDiagram = (): Diagram => ({ arrows: [], strokes: [], markers: [] })

export function diagramEdit(diagram: Diagram = emptyDiagram()): DiagramEdit {
  return {
    diagram,
    tool: 'arrow',
    snap: true,
    selected: null,
    past: [],
    future: [],
    placing: null,
    numbered: diagram.arrows.length === 0 || diagram.arrows.some((arrow) => arrow.n !== undefined),
  }
}

// Structural equality; a missing key and undefined are the same.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => same(x[key], y[key]))
}

export const canUndo = (edit: DiagramEdit): boolean => edit.past.length > 0
export const canRedo = (edit: DiagramEdit): boolean => edit.future.length > 0

/** What belongs into the exercise: nothing if nothing is drawn. */
export function editResult(edit: DiagramEdit): Diagram | undefined {
  return same(edit.diagram, emptyDiagram()) ? undefined : edit.diagram
}

export const withTool = (edit: DiagramEdit, tool: Tool): DiagramEdit =>
  ({ ...edit, tool, selected: null, placing: null })
export const withSnap = (edit: DiagramEdit, snap: boolean): DiagramEdit => ({ ...edit, snap })
export const select = (edit: DiagramEdit, selected: DiagramItem | null): DiagramEdit =>
  ({ ...edit, selected, placing: null })

// The switch follows the drawing; an empty one says nothing about it.
function restored(edit: DiagramEdit, diagram: Diagram): DiagramEdit {
  const numbered = diagram.arrows.length === 0 ? edit.numbered : diagram.arrows.some((a) => a.n !== undefined)
  return { ...edit, diagram, selected: null, placing: null, numbered }
}

export function undo(edit: DiagramEdit): DiagramEdit {
  const last = edit.past[edit.past.length - 1]
  if (!last) return edit
  return { ...restored(edit, last), past: edit.past.slice(0, -1), future: [...edit.future, edit.diagram] }
}

export function redo(edit: DiagramEdit): DiagramEdit {
  const next = edit.future[edit.future.length - 1]
  if (!next) return edit
  return { ...restored(edit, next), past: [...edit.past, edit.diagram], future: edit.future.slice(0, -1) }
}

function change(edit: DiagramEdit, next: Diagram): DiagramEdit {
  if (same(next, edit.diagram)) return edit
  return { ...edit, diagram: next, past: [...edit.past, edit.diagram].slice(-HISTORY), future: [] }
}

/** Numbers all arrows or none. */
export function withNumbers(edit: DiagramEdit, on: boolean): DiagramEdit {
  return { ...change(edit, { ...edit.diagram, arrows: numberedArrows(edit.diagram.arrows, on) }), numbered: on }
}

const clamp = (value: number, [min, max]: Range) => Math.min(Math.max(value, min), max)

// A whole number of grid steps, or of centimetres without the grid. Adding 0 turns -0 into 0.
const step = (edit: DiagramEdit, value: number) =>
  (edit.snap ? Math.round(value / GRID) * GRID : Math.round(value)) + 0

// The allowed range, cut down to the whole grid steps that can be seen.
function range(allowed: Range, visible: number | undefined): Range {
  if (visible === undefined) return allowed
  const edge = Math.min(allowed[1], Math.trunc(visible / GRID) * GRID)
  return [-edge, edge]
}

const point = (edit: DiagramEdit, at: Vec, visible?: Bounds): Point => ({
  x: clamp(step(edit, at.x), range(X, visible?.right)),
  y: clamp(step(edit, at.y), range(Y, visible?.top)),
})

function endNear(diagram: Diagram, at: Vec, radius: number): Point | undefined {
  let best: Point | undefined
  let bestDistance = Infinity
  for (const end of diagram.arrows.flatMap((a) => [a.from, a.to])) {
    const d = distance(pointToVec(end), at)
    if (d <= radius && d < bestDistance) [best, bestDistance] = [end, d]
  }
  return best
}

/** The new arrow is selected. `visible` is what can be seen and so taken again. */
export function addArrow(edit: DiagramEdit, from: Vec, to: Vec, visible?: Bounds, snapRadius = 0): DiagramEdit {
  const { diagram } = edit
  // Near the end of another arrow it starts exactly there.
  const start = endNear(diagram, from, snapRadius) ?? point(edit, from, visible)
  const end = point(edit, to, visible)
  if (same(start, end) || diagram.arrows.length >= MAX_ITEMS) return edit
  const arrow: Arrow = { from: { ...start }, to: end, spin: [], bend: 0, both: false, times: 1, also: [] }
  if (edit.numbered) {
    const used = new Set(diagram.arrows.flatMap((a) => balls(a)))
    let free = 1
    while (used.has(free)) free++
    if (free <= LAST_BALL) arrow.n = free
  }
  const added = change(edit, { ...diagram, arrows: [...diagram.arrows, arrow] })
  return select(added, { type: 'arrow', index: diagram.arrows.length })
}

// The whole box of a stroke stays inside.
const inside = (x: number, y: number, visible?: Bounds): Point => ({
  x: clamp(x, range(X, visible === undefined ? undefined : visible.right - STROKE_HALF_WIDTH)),
  y: clamp(y, range(Y, visible === undefined ? undefined : visible.top - STROKE_HALF_HEIGHT)),
})

/** Asks for a stroke at `at`. */
export function placeAt(edit: DiagramEdit, at: Vec, visible?: Bounds): DiagramEdit {
  if (edit.diagram.strokes.length >= MAX_ITEMS) return edit
  return { ...edit, selected: null, placing: inside(step(edit, at.x), step(edit, at.y), visible) }
}

/** Where a stroke at `pos` lies after a move by `by`, without pulling it onto the grid. */
export const shiftedStroke = (pos: Point, by: Vec, visible?: Bounds): Point =>
  inside(pos.x + Math.round(by.x), pos.y + Math.round(by.y), visible)

function strokeLabel(pos: Point, hand: Hand | undefined, stroke: Stroke | undefined): StrokeLabel {
  const label: StrokeLabel = { pos }
  if (hand) label.hand = hand
  if (stroke) label.stroke = stroke
  return label
}

const replaced = <T>(list: readonly T[], index: number, value: T) => list.map((v, i) => (i === index ? value : v))
const without = <T>(list: readonly T[], index: number) => list.filter((_, i) => i !== index)

/** Puts the chosen stroke where it was asked for. One without hand and stroke says nothing. */
export function addStroke(edit: DiagramEdit, hand?: Hand, stroke?: Stroke): DiagramEdit {
  const pos = edit.placing
  if (!pos || (!hand && !stroke)) return edit
  const strokes = [...edit.diagram.strokes, strokeLabel(pos, hand, stroke)]
  return { ...change(edit, { ...edit.diagram, strokes }), placing: null }
}

export function changeStroke(
  edit: DiagramEdit,
  index: number,
  hand?: Hand,
  stroke?: Stroke,
  pos?: Point,
): DiagramEdit {
  const label = edit.diagram.strokes[index]
  if (!label || (!hand && !stroke)) return edit
  const strokes = replaced(edit.diagram.strokes, index, strokeLabel(pos ?? label.pos, hand, stroke))
  return change(edit, { ...edit.diagram, strokes })
}

export function changeArrow(edit: DiagramEdit, index: number, changed: (arrow: Arrow) => Arrow): DiagramEdit {
  const arrow = edit.diagram.arrows[index]
  if (!arrow) return edit
  const next = changed(arrow)
  const arrows = replaced(edit.diagram.arrows, index, next)
  // Only other numbers move those of the other arrows, so that the numbers of a file stay.
  const renumber = edit.numbered && !same(balls(next), balls(arrow))
  return change(edit, { ...edit.diagram, arrows: renumber ? refilled(arrows, index) : arrows })
}

export function toggleSpin(edit: DiagramEdit, index: number, spin: Spin): DiagramEdit {
  return changeArrow(edit, index, (arrow) => {
    const opposite = spin === 'top' ? 'back' : spin === 'back' ? 'top' : null
    const next = arrow.spin.includes(spin)
      ? arrow.spin.filter((s) => s !== spin)
      : [...arrow.spin.filter((s) => s !== opposite), spin]
    return { ...arrow, spin: SPINS.filter((s) => next.includes(s)) }
  })
}

export function deleteItem(edit: DiagramEdit, item: DiagramItem): DiagramEdit {
  const { diagram } = edit
  let next: Diagram
  if (item.type === 'arrow') {
    const arrows = without(diagram.arrows, item.index)
    next = { ...diagram, arrows: edit.numbered ? refilled(arrows) : arrows }
  } else if (item.type === 'marker') {
    next = { ...diagram, markers: without(diagram.markers, item.index) }
  } else {
    next = { ...diagram, strokes: without(diagram.strokes, item.index) }
  }
  return select(change(edit, next), null)
}

// Without a change along an axis a point stays where it is, also off the grid.
function shifted(edit: DiagramEdit, from: Point, by: Vec, visible?: Bounds): Point {
  const dx = step(edit, by.x)
  const dy = step(edit, by.y)
  return {
    x: dx === 0 ? from.x : clamp(from.x + dx, range(X, visible?.right)),
    y: dy === 0 ? from.y : clamp(from.y + dy, range(Y, visible?.top)),
  }
}

// Both ends move together, only as far as both can go. One that is already outside does not jump.
const within = (value: number, [min, max]: Range, a: number, b: number) =>
  clamp(value, [Math.min(0, min - Math.min(a, b)), Math.max(0, max - Math.max(a, b))])

/** The diagram as it would be after `move`, for showing it while the finger is still down. */
export function moved(edit: DiagramEdit, item: DiagramItem, grip: Grip, by: Vec, visible?: Bounds): Diagram {
  const { diagram } = edit
  if (item.type === 'arrow') {
    const arrow = diagram.arrows[item.index]
    if (!arrow) return diagram
    let next: Arrow
    if (grip === 'from') next = { ...arrow, from: shifted(edit, arrow.from, by, visible) }
    else if (grip === 'to') next = { ...arrow, to: shifted(edit, arrow.to, by, visible) }
    else {
      // Only as far as both ends can go, so that the arrow keeps its shape.
      const dx = within(step(edit, by.x), range(X, visible?.right), arrow.from.x, arrow.to.x)
      const dy = within(step(edit, by.y), range(Y, visible?.top), arrow.from.y, arrow.to.y)
      next = {
        ...arrow,
        from: { x: arrow.from.x + dx, y: arrow.from.y + dy },
        to: { x: arrow.to.x + dx, y: arrow.to.y + dy },
      }
    }
    return same(next.from, next.to) ? diagram : { ...diagram, arrows: replaced(diagram.arrows, item.index, next) }
  }
  if (item.type === 'stroke') {
    const label = diagram.strokes[item.index]
    if (!label) return diagram
    const pos = inside(label.pos.x + step(edit, by.x), label.pos.y + step(edit, by.y), visible)
    return { ...diagram, strokes: replaced(diagram.strokes, item.index, { ...label, pos }) }
  }
  const marker = diagram.markers[item.index]
  if (!marker) return diagram
  const pos = shifted(edit, marker.pos, by, visible)
  return { ...diagram, markers: replaced(diagram.markers, item.index, { ...marker, pos }) }
}

/** One drag, by `by` centimetres: one step. */
export function move(edit: DiagramEdit, item: DiagramItem, grip: Grip, by: Vec, visible?: Bounds): DiagramEdit {
  return change(edit, moved(edit, item, grip, by, visible))
}

const playedTimes = (arrow: Arrow) => balls(arrow).length || arrow.times

// Every arrow gets as many numbers as it is played, in the order they were drawn.
function numberedArrows(arrows: readonly Arrow[], on: boolean): Arrow[] {
  let next = 1
  return arrows.map((arrow) => {
    const count = playedTimes(arrow)
    if (!on) {
      const plain: Arrow = { ...arrow, times: count, also: [] }
      delete plain.n
      return plain
    }
    const numbers: number[] = []
    for (let n = next; n <= Math.min(next + count - 1, LAST_BALL); n++) numbers.push(n)
    next += count
    return withBalls({ ...arrow, times: count }, numbers)
  })
}

/**
 * The arrow `fixed` keeps its numbers; all other balls stay in their order and take the free numbers from 1 on.
 * Arrows without numbers come last.
 */
function refilled(arrows: readonly Arrow[], fixed?: number): Arrow[] {
  const others = arrows.map((_, i) => i).filter((i) => i !== fixed)
  const queue = [
    ...others
      .flatMap((index) => balls(arrows[index]!).map((ball) => ({ ball, index })))
      .sort((a, b) => a.ball - b.ball)
      .map((b) => b.index),
    ...others
      .filter((index) => arrows[index]!.n === undefined)
      .flatMap((index) => Array.from({ length: arrows[index]!.times }, () => index)),
  ]
  const taken = new Set(fixed === undefined ? [] : balls(arrows[fixed]!))
  const free = Array.from({ length: LAST_BALL }, (_, i) => i + 1).filter((n) => !taken.has(n))
  const numbers = arrows.map((): number[] => [])
  queue.slice(0, free.length).forEach((index, i) => numbers[index]!.push(free[i]!))
  return arrows.map((arrow, index) => (index === fixed ? arrow : withBalls(arrow, numbers[index]!)))
}

/**
 * What the arrows say about hand and stroke, as loose strokes where their boxes were drawn. Unchanged if that would
 * be more than the file may hold.
 */
export function withLooseStrokes(diagram: Diagram): Diagram {
  const labelled = diagram.arrows.filter((a) => a.hand || a.stroke)
  if (labelled.length === 0 || diagram.strokes.length + labelled.length > MAX_ITEMS) return diagram
  const loose = labelled.map((arrow) => {
    const spot = labelSpot(arrowPath(arrow))
    return strokeLabel({ x: Math.round(spot.x) + 0, y: Math.round(spot.y) + 0 }, arrow.hand, arrow.stroke)
  })
  const arrows = diagram.arrows.map((arrow) => {
    const plain: Arrow = { ...arrow }
    delete plain.hand
    delete plain.stroke
    return plain
  })
  return { ...diagram, arrows, strokes: [...diagram.strokes, ...loose] }
}

/** What lies within `radius` cm of `at`: strokes and markers first, then the nearest arrow. */
export function itemAt(diagram: Diagram, at: Vec, radius: number): DiagramItem | null {
  for (let i = diagram.strokes.length - 1; i >= 0; i--) {
    const { pos } = diagram.strokes[i]!
    if (
      Math.abs(pos.x - at.x) <= Math.max(radius, STROKE_HALF_WIDTH) &&
      Math.abs(pos.y - at.y) <= Math.max(radius, STROKE_HALF_HEIGHT)
    ) return { type: 'stroke', index: i }
  }
  for (let i = diagram.markers.length - 1; i >= 0; i--) {
    if (distance(pointToVec(diagram.markers[i]!.pos), at) <= radius) return { type: 'marker', index: i }
  }
  const numbers = numberSpots(diagram)
  let best: number | null = null
  let bestDistance = Infinity
  // Of two equally near arrows the one drawn last, which lies on top. The number belongs to its arrow.
  for (let i = diagram.arrows.length - 1; i >= 0; i--) {
    const spot = numbers[i]
    const d = Math.min(distanceToPath(arrowPath(diagram.arrows[i]!), at), spot ? distance(spot, at) : Infinity)
    if (d <= radius && d < bestDistance) [best, bestDistance] = [i, d]
  }
  return best === null ? null : { type: 'arrow', index: best }
}

/** Where the arrow with `index` is held by a finger at `at`. */
export function gripAt(diagram: Diagram, index: number, at: Vec, radius: number): Grip {
  const arrow = diagram.arrows[index]!
  const from = distance(pointToVec(arrow.from), at)
  const to = distance(pointToVec(arrow.to), at)
  if (from <= radius && from <= to) return 'from'
  return to <= radius ? 'to' : 'whole'
}
