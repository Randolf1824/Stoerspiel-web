<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The only red of the app: who plays.
defineProps<{ player: string; size: number }>()
</script>

<template>
  <span
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center rounded-md bg-red text-on-red"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size / 2}px`, fontWeight: 500 }"
  >{{ player }}</span>
</template>
