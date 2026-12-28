<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The drawing of an exercise, seen from above (SPEC 4.5), for the editor, the timer, the builder and as a
// thumbnail in lists. It fills its parent; give it a size. Markers of players are not shown (SPEC 4.5).
import { computed, useTemplateRef } from 'vue'
import {
  arrowPath, ballHalfWidth, ballLabel, labelSpot, NUMBER_RADIUS, numberSpots, viewBounds, type Bounds,
} from '../../core/diagram/geometry'
import { mirrored, type Handedness } from '../../core/diagram/mirror'
import type { Diagram } from '../../core/model'
import { t } from '../../i18n'
import DiagramArrow from './DiagramArrow.vue'
import DiagramBadge from './DiagramBadge.vue'
import DiagramBall from './DiagramBall.vue'
import { badge } from './labels'
import { useElementSize } from './useElementSize'
import { useReducedMotion } from './useReducedMotion'
import { viewport, type Size } from './viewport'

const props = withDefaults(
  defineProps<{
    diagram: Diagram
    /** mirrors the half of a left-handed player; leave out for a diagram that is mirrored already */
    leftHanded?: Handedness
    /** no texts, stronger lines, never a ball */
    thumbnail?: boolean
    /** size of a thumbnail in px, so that its lines stay at least one px wide */
    thumbnailSize?: Size
    /** a ball flies along the arrows, unless the system asks for less motion */
    animated?: boolean
    ballTime?: number
    /** a fixed part to show, so that the builder does not jump while drawing */
    view?: Bounds
    /** marks the ends of the arrows, where they can be taken */
    grips?: boolean
  }>(),
  {
    leftHanded: undefined,
    thumbnailSize: () => ({ width: 40, height: 56 }),
    ballTime: undefined,
    view: undefined,
  },
)

const root = useTemplateRef<HTMLElement>('root')
// A list holds hundreds of thumbnails: they need no observer.
const size = useElementSize(root, !props.thumbnail)
const reduced = useReducedMotion(!props.thumbnail)

const shown = computed(() => {
  const hands = props.leftHanded
  return hands && (hands.leftA || hands.leftB) ? mirrored(props.diagram, hands) : props.diagram
})
const bounds = computed(() => props.view ?? viewBounds(shown.value))
const box = computed(() => {
  const { left, right, top, bottom } = bounds.value
  return `${left} ${0 - top} ${right - left} ${top - bottom}`
})
const width = computed(() =>
  props.thumbnail ? Math.max(5, 1 / viewport(props.thumbnailSize, bounds.value).scale) : 3,
)
const paths = computed(() => shown.value.arrows.map(arrowPath))
const gripRadius = computed(() => 6 / (viewport(size.value, bounds.value).scale || 1))
const badges = computed(() =>
  shown.value.arrows.flatMap((arrow, index) => {
    const text = badge(arrow.hand, arrow.stroke)
    return text ? [{ text, spot: labelSpot(paths.value[index]!) }] : []
  }),
)
const numbers = computed(() => {
  const spots = numberSpots(shown.value)
  return shown.value.arrows.flatMap((arrow, index) => {
    const text = ballLabel(arrow)
    const spot = spots[index]
    return text !== null && spot ? [{ text, spot, half: ballHalfWidth(text) }] : []
  })
})
const description = computed(() => {
  const { arrows, strokes, markers } = shown.value
  // There is nothing to say about an empty table.
  return arrows.length + strokes.length + markers.length === 0
    ? undefined
    : t('diagram_description', arrows.length)
})
const moving = computed(
  () => !props.thumbnail && (props.ballTime !== undefined || (props.animated && !reduced.value)),
)
</script>

<template>
  <div
    ref="root"
    data-diagram
    class="relative min-h-0 min-w-0 overflow-hidden"
    :role="description ? 'img' : undefined"
    :aria-label="description"
  >
    <svg
      class="pointer-events-none absolute inset-0 size-full"
      :viewBox="box"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="-76" y="-137" width="152" height="274" class="fill-table stroke-table-line" stroke-width="2.5" />
      <line
        v-for="x in [-0.8, 0.8]"
        :key="x"
        :x1="x"
        y1="-137"
        :x2="x"
        y2="137"
        class="stroke-table-line"
        stroke-width="0.6"
        opacity="0.7"
      />
      <rect x="-92" y="-3" width="184" height="6" class="fill-net stroke-net-edge" stroke-width="1.2" />
      <circle v-for="x in [-94, 94]" :key="x" :cx="x" cy="0" r="7" class="fill-net-edge" />
      <DiagramArrow
        v-for="(arrow, index) in shown.arrows"
        :key="index"
        :path="paths[index]!"
        :spin="arrow.spin"
        :both="arrow.both"
        :width="width"
      />
      <g v-for="(marker, index) in shown.markers" :key="index">
        <circle :cx="marker.pos.x" :cy="0 - marker.pos.y" r="11" class="fill-table-line" />
        <text
          v-if="!thumbnail"
          :x="marker.pos.x"
          :y="0 - marker.pos.y"
          text-anchor="middle"
          dominant-baseline="central"
          font-size="11"
          font-weight="600"
          class="fill-table-ink"
        >{{ marker.label }}</text>
      </g>
      <!-- Numbers and boxes lie on top of all lines. -->
      <template v-if="!thumbnail">
        <DiagramBadge
          v-for="(item, index) in badges"
          :key="index"
          :text="item.text"
          :x="item.spot.x"
          :y="0 - item.spot.y"
        />
        <g v-for="(item, index) in numbers" :key="index">
          <rect
            :x="item.spot.x - item.half"
            :y="0 - item.spot.y - NUMBER_RADIUS"
            :width="2 * item.half"
            :height="2 * NUMBER_RADIUS"
            :rx="NUMBER_RADIUS"
            class="fill-table-line stroke-table-ink"
            stroke-width="1"
          />
          <text
            :x="item.spot.x"
            :y="0 - item.spot.y"
            text-anchor="middle"
            dominant-baseline="central"
            font-size="11"
            font-weight="600"
            class="fill-table-ink"
          >{{ item.text }}</text>
        </g>
        <template v-for="(label, index) in shown.strokes" :key="index">
          <DiagramBadge :text="badge(label.hand, label.stroke)" :x="label.pos.x" :y="0 - label.pos.y" />
        </template>
      </template>
      <template v-if="grips">
        <template v-for="(path, index) in paths" :key="index">
          <circle
            v-for="(end, which) in [path.start, path.end]"
            :key="which"
            data-grip
            :cx="end.x"
            :cy="0 - end.y"
            :r="gripRadius"
            class="fill-table-line stroke-table-ink"
            :stroke-width="gripRadius / 4"
          />
        </template>
      </template>
      <DiagramBall v-if="moving" :diagram="shown" :time="ballTime" />
    </svg>
  </div>
</template>
