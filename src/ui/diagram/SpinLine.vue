<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// A piece of table with the line of one spin, drawn like in the diagram: never told apart by colour alone.
import type { Spin } from '../../core/model'
import DiagramArrow from './DiagramArrow.vue'

defineProps<{ spin: readonly Spin[] }>()
const path = { start: { x: -26, y: -3 }, control: { x: -2, y: -3 }, end: { x: 22, y: -3 } }
</script>

<template>
  <svg class="h-4.5 w-9 shrink-0 bg-table" viewBox="-30 -15 60 30" aria-hidden="true" focusable="false">
    <DiagramArrow :path="path" :spin="spin" :both="false" :width="3.4" />
  </svg>
</template>
