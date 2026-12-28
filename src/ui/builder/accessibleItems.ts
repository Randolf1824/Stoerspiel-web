// SPDX-License-Identifier: GPL-3.0-or-later
// What lies on the table, each with its own words, for use without gestures (SPEC 6.3).
import type { DiagramItem } from '../../core/diagram/edit'
import { arrowPath, ballLabel, pointAt, pointToVec, type Vec } from '../../core/diagram/geometry'
import type { Diagram, Point } from '../../core/model'
import { t } from '../../i18n'
import { badge } from '../diagram/labels'

/** Nearer to the middle line than this is "middle". */
const MIDDLE_HALF = 25

export interface AccessibleItem { item: DiagramItem; name: string; at: Vec }

function place({ x, y }: Point): string {
  const side = x < -MIDDLE_HALF ? 'builder_left' : x > MIDDLE_HALF ? 'builder_right' : 'builder_middle'
  return t('builder_place', y > 0 ? 'B' : 'A', t(side))
}

export function accessibleItems(diagram: Diagram): AccessibleItem[] {
  return [
    ...diagram.arrows.map((arrow, index): AccessibleItem => {
      const title = arrow.n === undefined ? t('arrow_title_plain') : t('builder_arrow_ball', ballLabel(arrow)!)
      const spin = arrow.spin.map((s) => t(`spin_${s}`))
      const way = t('builder_from_to', place(arrow.from), place(arrow.to))
      const name = [title, ...spin, way].join(', ')
      return { item: { type: 'arrow', index }, name, at: pointAt(arrowPath(arrow), 0.5) }
    }),
    ...diagram.strokes.map((label, index): AccessibleItem => ({
      item: { type: 'stroke', index },
      name: `${t('builder_stroke_named', badge(label.hand, label.stroke))}, ${place(label.pos)}`,
      at: pointToVec(label.pos),
    })),
    ...diagram.markers.map((marker, index): AccessibleItem => ({
      item: { type: 'marker', index },
      name: `${t('builder_marker_named', marker.label)}, ${place(marker.pos)}`,
      at: pointToVec(marker.pos),
    })),
  ]
}
