<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// At a change of phase name, player and drawing fade over to what comes (design system, Bewegung).
defineProps<{ state: string }>()
</script>

<template>
  <!-- Both lie in the same cell while they cross. The leaving one keeps what it showed. -->
  <div class="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
    <Transition
      enter-active-class="transition-opacity duration-250 ease-standard"
      leave-active-class="pointer-events-none transition-opacity duration-250 ease-standard"
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
    >
      <div :key="state" class="col-start-1 row-start-1 min-h-0 min-w-0"><slot /></div>
    </Transition>
  </div>
</template>
