// SPDX-License-Identifier: GPL-3.0-or-later
// The drawing as it is shown with left-handed players (SPEC 4.5).
import type { Diagram, Point } from '../model'

export interface Handedness { leftA: boolean; leftB: boolean }

export const RIGHT_HANDED: Handedness = { leftA: false, leftB: false }

/** With the roles changed: B stands on side A of the drawing. */
export const swappedHands = (hands: Handedness): Handedness => ({ leftA: hands.leftB, leftB: hands.leftA })

/**
 * The half of a left-handed player is mirrored at the long axis, and the bend of an arrow follows the player who
 * plays it. Hand, stroke and texts stay.
 */
export function mirrored(diagram: Diagram, { leftA, leftB }: Handedness): Diagram {
  const isLeft = (p: Point) => (p.y < 0 && leftA) || (p.y > 0 && leftB)
  const turned = (p: Point): Point => (isLeft(p) ? { x: 0 - p.x, y: p.y } : p)
  const result: Diagram = {
    arrows: diagram.arrows.map((a) => ({
      ...a, from: turned(a.from), to: turned(a.to), bend: isLeft(a.from) ? 0 - a.bend : a.bend,
    })),
    markers: diagram.markers.map((m) => ({ ...m, pos: turned(m.pos) })),
    strokes: diagram.strokes.map((s) => ({ ...s, pos: turned(s.pos) })),
  }
  if (diagram.playerA) result.playerA = turned(diagram.playerA)
  if (diagram.playerB) result.playerB = turned(diagram.playerB)
  return result
}
