<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// One arrow: colour and pattern together carry the spin (SPEC 4.5). Coordinates in cm, y turned for the screen.
import { computed } from 'vue'
import { add, beside, directionAt, left, scale, subtract, type ArrowPath, type Vec } from '../../core/diagram/geometry'
import type { Spin } from '../../core/model'

const props = defineProps<{ path: ArrowPath; spin: readonly Spin[]; both: boolean; width: number }>()

/** Distance of the line for side spin from its arrow, in centimetres. */
const SIDE_DISTANCE = 6
/** The head at the bounce point has its tip a little beyond it. */
const HEAD_BEYOND = 0.25

const xy = ({ x, y }: Vec) => `${x} ${0 - y}`
const look = computed(() => {
  const w = props.width
  if (props.spin.includes('top')) return { stroke: 'stroke-spin-top', fill: 'fill-spin-top', dash: undefined }
  if (props.spin.includes('back')) {
    return { stroke: 'stroke-spin-back', fill: 'fill-spin-back', dash: `${3.3 * w} ${2.3 * w}` }
  }
  return { stroke: 'stroke-spin-none', fill: 'fill-spin-none', dash: `0.1 ${2.3 * w}` }
})
const line = computed(() => `M${xy(props.path.start)} Q${xy(props.path.control)} ${xy(props.path.end)}`)
const side = computed(() =>
  props.spin.includes('side') ? `M${beside(props.path, SIDE_DISTANCE).map(xy).join(' L')}` : '',
)
const heads = computed(() => {
  const length = 4 * props.width
  const head = (at: Vec, direction: Vec) => {
    const tip = add(at, scale(direction, length * HEAD_BEYOND))
    const back = subtract(tip, scale(direction, length))
    const half = scale(left(direction), length * 0.5)
    return [tip, add(back, half), subtract(back, half)].map(xy).join(' ')
  }
  const end = directionAt(props.path, 1)
  if (end.x === 0 && end.y === 0) return []
  const list = [head(props.path.end, end)]
  if (props.both) list.push(head(props.path.start, scale(directionAt(props.path, 0), -1)))
  return list
})
</script>

<template>
  <g>
    <path
      data-line
      :d="line"
      fill="none"
      :class="look.stroke"
      :stroke-width="width"
      stroke-linecap="round"
      :stroke-dasharray="look.dash"
    />
    <path
      v-if="side"
      data-side
      :d="side"
      fill="none"
      class="stroke-spin-side"
      :stroke-width="width * 0.7"
      stroke-linecap="round"
    />
    <polygon v-for="(points, index) in heads" :key="index" data-head :points="points" :class="look.fill" />
  </g>
</template>
