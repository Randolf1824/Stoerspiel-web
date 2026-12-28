<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
withDefaults(defineProps<{ title: string; text?: string; outline?: 'list' | 'table' }>(), {
  text: undefined,
  outline: 'list',
})
</script>

<template>
  <!-- The dashed outline of what is missing, what is the case, and what to do. -->
  <div class="flex w-full flex-col gap-2 border border-dashed border-mute px-4.5 py-5.5">
    <div v-if="outline === 'table'" aria-hidden="true" class="mb-2 h-24 border border-dashed border-mute p-1.5">
      <div class="h-full border border-dashed border-mute" />
    </div>
    <h2 class="text-section">{{ title }}</h2>
    <p v-if="text" class="text-body-small text-mute">{{ text }}</p>
    <slot />
  </div>
</template>
