<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The ball along the arrows (SPEC 6.3). Only its own circle changes from frame to frame.
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { ballFlight } from '../../core/diagram/ballFlight'
import type { Diagram } from '../../core/model'

/** `time` shows the ball as it is this many milliseconds after its start, without moving. */
const props = defineProps<{ diagram: Diagram; time?: number }>()

const circle = useTemplateRef<SVGCircleElement>('circle')
const flight = computed(() => ballFlight(props.diagram))
let frame: number | undefined
let start: number | undefined

function draw(millis: number) {
  const element = circle.value
  if (!element) return
  const at = flight.value.ballAt(millis)
  element.style.display = at ? '' : 'none'
  if (!at) return
  element.setAttribute('cx', String(at.x))
  element.setAttribute('cy', String(0 - at.y))
}

function stop() {
  if (frame !== undefined) cancelAnimationFrame(frame)
  frame = undefined
}

function run() {
  stop()
  start = undefined
  if (props.time !== undefined) return draw(props.time)
  draw(0)
  if (typeof requestAnimationFrame !== 'function') return
  const step = (now: number) => {
    start ??= now
    draw(now - start)
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

onMounted(run)
watch([flight, () => props.time], run, { flush: 'post' })
onBeforeUnmount(stop)
</script>

<template>
  <circle ref="circle" data-ball r="5" class="fill-table-line stroke-table-ink" stroke-width="1.2" />
</template>
