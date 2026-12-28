<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import TableSurface from './TableSurface.vue'

defineProps<{
  figure: string
  figureLabel: string
  /** number and word, such as ['6', 'exercises'] */
  details: [number: string, word: string][]}>()
</script>

<template>
  <TableSurface net="vertical">
    <p class="text-[length:min(var(--text-figure),9vw)] leading-tight">{{ figure }}</p>
    <p class="text-label text-table-mute">{{ figureLabel }}</p>
    <template #second>
      <ul class="flex flex-col gap-1">
        <li v-for="[number, word] in details" :key="word" class="flex flex-wrap items-baseline gap-x-1">
          <span class="text-[length:min(var(--text-index),6vw)]">{{ number }}</span>
          <span class="min-w-0 text-[length:min(var(--text-body-small),5vw)] wrap-break-word">{{ word }}</span>
        </li>
      </ul>
    </template>
  </TableSurface>
</template>
