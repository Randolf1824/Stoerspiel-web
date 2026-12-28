// SPDX-License-Identifier: GPL-3.0-or-later
// The way of the ball through a diagram (SPEC 6.3): along each arrow, back if it has two heads, then on to where it
// is hit next, and after the last one a pause and from the start again.
import { balls } from '../balls'
import type { Arrow, Diagram } from '../model'
import { add, arrowPath, distance, pointAt, scale } from './geometry'
import type { ArrowPath, Vec } from './geometry'

const CM_PER_SECOND = 350
const SHORTEST_LEG_MILLIS = 250
/** Without a ball between two rounds. */
export const BALL_PAUSE_MILLIS = 800

export interface BallFlight {
  /** one round without the pause, in milliseconds */
  duration: number
  /** null during the pause and if there is nothing to fly along */
  ballAt(millis: number): Vec | null
}

function legMillis(path: ArrowPath): number {
  const middle = pointAt(path, 0.5)
  const length = distance(path.start, middle) + distance(middle, path.end)
  return Math.max(SHORTEST_LEG_MILLIS, Math.round((length / CM_PER_SECOND) * 1000))
}

// Ball for ball: an arrow comes up as often as it is played.
function ordered(arrows: readonly Arrow[]): Arrow[] {
  if (arrows.every((a) => a.n !== undefined)) {
    return arrows
      .flatMap((arrow) => balls(arrow).map((ball) => ({ ball, arrow })))
      .sort((a, b) => a.ball - b.ball)
      .map((entry) => entry.arrow)
  }
  return arrows.flatMap((arrow) => Array.from({ length: arrow.times }, () => arrow))
}

export function ballFlight(diagram: Diagram): BallFlight {
  const paths = ordered(diagram.arrows).flatMap((arrow) => {
    const path = arrowPath(arrow)
    // With two heads the ball is played back the same way.
    return arrow.both ? [path, { start: path.end, control: path.control, end: path.start }] : [path]
  })
  const legs = paths
    .flatMap((path, index) => {
      const next = paths[index + 1]
      if (!next || distance(next.start, path.end) === 0) return [path]
      return [path, { start: path.end, control: scale(add(path.end, next.start), 0.5), end: next.start }]
    })
    .map((path) => ({ path, millis: legMillis(path) }))
  const duration = legs.reduce((sum, leg) => sum + leg.millis, 0)
  return {
    duration,
    ballAt(millis: number): Vec | null {
      if (legs.length === 0) return null
      let left = millis % (duration + BALL_PAUSE_MILLIS)
      for (const leg of legs) {
        if (left < leg.millis) return pointAt(leg.path, left / leg.millis)
        left -= leg.millis
      }
      return null
    },
  }
}
