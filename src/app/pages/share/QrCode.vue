<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Dark on light in both modes, since that is what every reader expects, with every module on whole device pixels.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { QUIET, type QrMatrix } from './qrMatrix'

const props = defineProps<{ code: QrMatrix; label: string }>()

const box = ref<HTMLElement>()
const width = ref(0)
let observer: ResizeObserver | undefined
onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => (width.value = entry?.contentRect.width ?? 0))
  observer.observe(box.value!)
})
onBeforeUnmount(() => observer?.disconnect())

const modules = computed(() => props.code.size + 2 * QUIET)

/** CSS pixels of the drawing; undefined before it has been measured. */
const side = computed(() => {
  const ratio = window.devicePixelRatio || 1
  const cell = Math.floor((width.value * ratio) / modules.value)
  return cell > 0 ? (cell * modules.value) / ratio : undefined
})

/** One path over all dark modules, so that no seams show between them. */
const path = computed(() => {
  const { size, dark } = props.code
  let d = ''
  for (let i = 0; i < dark.length; i++) {
    if (dark[i]) d += `M${(i % size) + QUIET} ${Math.floor(i / size) + QUIET}h1v1h-1z`
  }
  return d
})
</script>

<template>
  <div ref="box" class="flex aspect-square w-full items-center justify-center rounded-md bg-table-line">
    <svg
      role="img"
      :aria-label="label"
      :viewBox="`0 0 ${modules} ${modules}`"
      :width="side"
      :height="side"
      :class="side === undefined && 'size-full'"
      shape-rendering="crispEdges"
    >
      <path :d="path" class="fill-table-ink" />
    </svg>
  </div>
</template>
