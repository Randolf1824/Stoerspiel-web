// SPDX-License-Identifier: GPL-3.0-or-later
// Positions in centimetres with the axes of SPEC 4.5: x to the right, y towards player B.
import { balls } from '../balls'
import type { Arrow, Diagram, Point } from '../model'

export interface Vec { x: number; y: number }

// Adding 0 turns -0 into 0.
export const vec = (x: number, y: number): Vec => ({ x: x + 0, y: y + 0 })
export const add = (a: Vec, b: Vec): Vec => vec(a.x + b.x, a.y + b.y)
export const subtract = (a: Vec, b: Vec): Vec => vec(a.x - b.x, a.y - b.y)
export const scale = (a: Vec, factor: number): Vec => vec(a.x * factor, a.y * factor)
export const lengthOf = (a: Vec): number => Math.hypot(a.x, a.y)
export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y)

/** Length 1 in the same direction; the zero vector stays. */
export function unit(a: Vec): Vec {
  const length = lengthOf(a)
  return length === 0 ? vec(0, 0) : vec(a.x / length, a.y / length)
}

/** Turned a quarter to the left. */
export const left = (a: Vec): Vec => vec(-a.y, a.x)

const SAMPLES = 48

/** The way of one ball: a quadratic Bézier curve. */
export interface ArrowPath { start: Vec; control: Vec; end: Vec }

export function pointAt({ start, control, end }: ArrowPath, t: number): Vec {
  const u = 1 - t
  return add(add(scale(start, u * u), scale(control, 2 * u * t)), scale(end, t * t))
}

/** The direction of flight at `t`, with length 1. */
export function directionAt({ start, control, end }: ArrowPath, t: number): Vec {
  const tangent = add(scale(subtract(control, start), 1 - t), scale(subtract(end, control), t))
  return unit(lengthOf(tangent) === 0 ? subtract(end, start) : tangent)
}

/** Points along a line `offset` cm to the left of the way, for side spin. */
export function beside(path: ArrowPath, offset: number): Vec[] {
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES
    return add(pointAt(path, t), scale(left(directionAt(path, t)), offset))
  })
}

export function distanceToPath(path: ArrowPath, point: Vec): number {
  let from = path.start
  let best = distance(point, from)
  for (let i = 1; i <= SAMPLES; i++) {
    const to = pointAt(path, i / SAMPLES)
    const step = subtract(to, from)
    const square = step.x * step.x + step.y * step.y
    const along = square === 0
      ? 0
      : Math.min(Math.max(((point.x - from.x) * step.x + (point.y - from.y) * step.y) / square, 0), 1)
    best = Math.min(best, distance(point, add(from, scale(step, along))))
    from = to
  }
  return best
}

/** The apex lies bend % of half the length beside the straight line, so the control point twice as far. */
export function arrowPath(arrow: Arrow): ArrowPath {
  const start = vec(arrow.from.x, arrow.from.y)
  const end = vec(arrow.to.x, arrow.to.y)
  const middle = scale(add(start, end), 0.5)
  const chord = subtract(end, start)
  return { start, control: add(middle, scale(unit(left(chord)), (lengthOf(chord) * arrow.bend) / 100)), end }
}

export interface Bounds { left: number; bottom: number; right: number; top: number }

const VIEW_X = 100
const VIEW_Y = 165
const VIEW_MARGIN = 20

/** What has to be visible: the table with its net posts, grown so that everything drawn fits. Centred. */
export function viewBounds(diagram: Diagram): Bounds {
  const points: Vec[] = [...diagram.markers, ...diagram.strokes].map((item) => vec(item.pos.x, item.pos.y))
  numberSpots(diagram).forEach((spot, index) => {
    if (!spot) return
    // A long circle counts with its whole width.
    const extra = ballHalfWidth(ballLabel(diagram.arrows[index]!)!) - NUMBER_RADIUS
    points.push(vec(spot.x - extra, spot.y), vec(spot.x + extra, spot.y))
  })
  for (const arrow of diagram.arrows) {
    const path = arrowPath(arrow)
    points.push(path.start, pointAt(path, 0.5), path.end)
  }
  const x = Math.max(VIEW_X, ...points.map((p) => Math.abs(p.x) + VIEW_MARGIN))
  const y = Math.max(VIEW_Y, ...points.map((p) => Math.abs(p.y) + VIEW_MARGIN))
  return { left: -x, bottom: -y, right: x, top: y }
}

// How far from the start of an arrow its own words stand, on a short one at most at this share.
const LABEL_DISTANCE = 36
const LABEL_SHARE = 0.3

/** Where the box for the hand and stroke of an arrow is drawn. */
export function labelSpot(path: ArrowPath): Vec {
  return pointAt(path, Math.min(LABEL_DISTANCE / distance(path.start, path.end), LABEL_SHARE))
}

// The circle of a number: how far back from the tip, how far aside, and apart from the next one.
const NUMBER_BACK = 6
const NUMBER_ASIDE = 15
const NUMBER_APART = 19
const NUMBER_TRIES = 5
const LEFT_EDGE = -100
const CHARACTER_HALF = 3.3

export const NUMBER_RADIUS = 9

/** What stands in the circle of an arrow: "3", "3–4", "1, 3", "2×" without numbers; null if nothing. */
export function ballLabel(arrow: Arrow): string | null {
  if (arrow.n === undefined) return arrow.times > 1 ? `${arrow.times}×` : null
  const rows: { first: number; last: number }[] = []
  for (const ball of balls(arrow)) {
    const row = rows[rows.length - 1]
    if (row && ball === row.last + 1) row.last = ball
    else rows.push({ first: ball, last: ball })
  }
  return rows.map((r) => (r.first === r.last ? `${r.first}` : `${r.first}–${r.last}`)).join(', ')
}

/** Half the width of the circle, which is longer for more than two characters. */
export const ballHalfWidth = (label: string): number =>
  Math.max(NUMBER_RADIUS, label.length * CHARACTER_HALF + 2)

/**
 * Where the number of each arrow stands, null without one: left of the head, as seen on the screen (above a level
 * arrow). Where that place is taken it moves back along its arrow.
 */
export function numberSpots(diagram: Diagram): (Vec | null)[] {
  const taken: { spot: Vec; wider: number }[] = []
  return diagram.arrows.map((arrow) => {
    const label = ballLabel(arrow)
    if (label === null) return null
    const extra = ballHalfWidth(label) - NUMBER_RADIUS
    const path = arrowPath(arrow)
    const length = distance(path.start, path.end)
    const spotAt = (back: number): Vec => {
      const t = Math.min(Math.max(1 - back / length, 0), 1)
      const side = left(directionAt(path, t))
      const leftwards = side.x < 0 || (side.x === 0 && side.y > 0)
      const aside = scale(side, leftwards ? NUMBER_ASIDE + extra : -(NUMBER_ASIDE + extra))
      const spot = add(pointAt(path, t), aside)
      // A long circle that would leave the drawing on the left goes to the other side.
      return extra > 0 && spot.x - NUMBER_RADIUS - extra < LEFT_EDGE ? subtract(pointAt(path, t), aside) : spot
    }
    let chosen: Vec | undefined
    for (let i = 0; i < NUMBER_TRIES && !chosen; i++) {
      const candidate = spotAt(NUMBER_BACK + i * NUMBER_APART)
      if (taken.every((o) => distance(o.spot, candidate) >= NUMBER_APART + extra + o.wider)) chosen = candidate
    }
    chosen ??= spotAt(NUMBER_BACK)
    taken.push({ spot: chosen, wider: extra })
    return chosen
  })
}

export const pointToVec = (point: Point): Vec => vec(point.x, point.y)
