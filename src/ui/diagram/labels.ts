// SPDX-License-Identifier: GPL-3.0-or-later
// Short forms on the table and the words of the legend (SPEC 4.5).
import type { Hand, Stroke } from '../../core/model'
import { t } from '../../i18n'

/** "FH-T": hand and stroke in short, as far as they are given; empty if neither is. */
export function badge(hand?: Hand, stroke?: Stroke): string {
  return [hand && t(`diagram_hand_${hand}`), stroke && t(`diagram_stroke_${stroke}`)].filter(Boolean).join('-')
}
