// SPDX-License-Identifier: GPL-3.0-or-later
// From the first press on the table until nothing more follows. A tap waits for a moment before it counts: a second
// press nearby that is dragged draws an arrow instead, with every tool (SPEC 6.3).
import {
  addArrow, deleteItem, gripAt, itemAt, move, moved, placeAt, select,
  type DiagramEdit, type DiagramItem, type Grip,
} from '../../core/diagram/edit'
import { subtract, type Vec } from '../../core/diagram/geometry'
import type { Diagram } from '../../core/model'
import type { ScreenPoint, Viewport } from '../diagram/viewport'

/** How near a pointer has to be to take something, in px, so that it works at every size. */
const REACH = 24
/** A new arrow that starts this near an end of another one starts there, in px. */
const ARROW_SNAP = 18
const SLOP = 8
export const DOUBLE_TAP_MILLIS = 300

/** A pointer relative to the drawing, in px. */
export interface Press extends ScreenPoint { pointerId: number }

export interface GestureHost {
  edit(): DiagramEdit
  change(next: DiagramEdit): void
  /** the drawing under the finger; null once it is lifted */
  preview(diagram: Diagram | null): void
  viewport(): Viewport
}

interface Down {
  press: Press
  view: Viewport
  start: Vec
  radius: number
  held: DiagramItem | null
  grip: Grip
  dragged: boolean
}
interface Tap { down: Down; tool: DiagramEdit['tool']; timer: ReturnType<typeof setTimeout> }

export function createGestures(host: GestureHost) {
  let down: Down | undefined
  /** a tap that still waits; kept while the second press is down */
  let waiting: Tap | undefined
  let second = false

  function begin(press: Press): Down {
    const view = host.viewport()
    const edit = host.edit()
    const start = view.toCm(press)
    const radius = REACH / view.scale
    const held = edit.tool === 'select' ? itemAt(edit.diagram, start, radius) : null
    const grip = held?.type === 'arrow' ? gripAt(edit.diagram, held.index, start, radius) : 'whole'
    return { press, view, start, radius, held, grip, dragged: false }
  }

  const arrowTo = (from: Down, to: ScreenPoint) =>
    addArrow(host.edit(), from.start, from.view.toCm(to), from.view.visible, ARROW_SNAP / from.view.scale)

  // The tap means what it meant when it was made, on the drawing as it is when it counts.
  function tap({ down: at, tool }: Tap) {
    const now = host.edit()
    const edit = { ...now, tool }
    const item = itemAt(edit.diagram, at.start, at.radius)
    const visible = at.view.visible
    let next: DiagramEdit | null = null
    // On a box that is there already: change it. Anywhere else: a new one.
    if (tool === 'stroke') next = item?.type === 'stroke' ? select(edit, item) : placeAt(edit, at.start, visible)
    // A marker from a file has nothing to set.
    else if (tool === 'select') next = select(edit, item?.type === 'marker' ? null : item)
    else if (tool === 'delete' && item) next = deleteItem(edit, item)
    if (next && next !== edit) host.change({ ...next, tool: now.tool })
  }

  function takeTap() {
    if (!waiting) return
    clearTimeout(waiting.timer)
    const taken = waiting
    waiting = undefined
    tap(taken)
  }

  return {
    down(press: Press) {
      if (down) return
      second = false
      if (waiting) {
        clearTimeout(waiting.timer)
        const first = waiting.down.press
        if (Math.hypot(press.x - first.x, press.y - first.y) > REACH * 2) takeTap()
        else second = true
      }
      down = begin(press)
    },
    move(press: Press) {
      if (!down || press.pointerId !== down.press.pointerId) return
      if (Math.hypot(press.x - down.press.x, press.y - down.press.y) > SLOP) down.dragged = true
      if (!down.dragged) return
      const edit = host.edit()
      if (second || edit.tool === 'arrow') host.preview(arrowTo(down, press).diagram)
      else if (down.held) {
        const by = subtract(down.view.toCm(press), down.start)
        host.preview(moved(edit, down.held, down.grip, by, down.view.visible))
      }
    },
    up(press: Press) {
      if (!down || press.pointerId !== down.press.pointerId) return
      const ended = down
      down = undefined
      host.preview(null)
      const edit = host.edit()
      if (second) {
        second = false
        if (!ended.dragged) return takeTap()
        waiting = undefined
        host.change(arrowTo(ended, press))
      } else if (ended.dragged) {
        if (edit.tool === 'arrow') host.change(arrowTo(ended, press))
        else if (ended.held) {
          const by = subtract(ended.view.toCm(press), ended.start)
          host.change(move(edit, ended.held, ended.grip, by, ended.view.visible))
        }
      } else {
        waiting = { down: ended, tool: edit.tool, timer: setTimeout(takeTap, DOUBLE_TAP_MILLIS) }
      }
    },
    cancel(press: Press) {
      if (!down || press.pointerId !== down.press.pointerId) return
      down = undefined
      waiting = undefined
      second = false
      host.preview(null)
    },
    dispose() {
      clearTimeout(waiting?.timer)
      waiting = undefined
      down = undefined
    },
  }
}
