// SPDX-License-Identifier: GPL-3.0-or-later
// Where a centimetre of the table lies on the screen (SPEC 4.5): player A at the bottom, y towards player B.
import { viewBounds, type Bounds, type Vec } from '../../core/diagram/geometry'
import type { Diagram } from '../../core/model'

export interface Size { width: number; height: number }
export interface ScreenPoint { x: number; y: number }

export interface Viewport {
  /** pixels per centimetre */
  scale: number
  /** what the element shows: more than the bounds, which only have to fit into it */
  visible: Bounds
  toScreen(point: Vec): ScreenPoint
  toCm(point: ScreenPoint): Vec
}

/** Like an SVG with this viewBox and "meet": the bounds are centred. */
export function viewport(size: Size, bounds: Bounds): Viewport {
  const scale = Math.min(size.width / (bounds.right - bounds.left), size.height / (bounds.top - bounds.bottom))
  const toScreen = ({ x, y }: Vec) => ({ x: size.width / 2 + x * scale, y: size.height / 2 - y * scale })
  const toCm = ({ x, y }: ScreenPoint) =>
    ({ x: (x - size.width / 2) / scale + 0, y: (size.height / 2 - y) / scale + 0 })
  if (!(scale > 0)) return { scale: 0, visible: bounds, toScreen, toCm }
  const x = size.width / 2 / scale
  const y = size.height / 2 / scale
  return { scale, visible: { left: -x, bottom: -y, right: x, top: y }, toScreen, toCm }
}

/** The part the builder shows: the table with room behind it, or more if the drawing needs it. */
export function builderBounds(diagram: Diagram): Bounds {
  const drawn = viewBounds(diagram)
  const x = Math.max(drawn.right, 105)
  const y = Math.max(drawn.top, 180)
  return { left: -x, bottom: -y, right: x, top: y }
}
