<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
defineProps<{ title: string; label?: string; meta?: string }>()
</script>

<template>
  <div class="mb-5">
    <p v-if="label" class="mb-1 text-label text-mute">{{ label }}</p>
    <div class="flex items-center gap-3">
      <h2 class="min-w-0 flex-1 text-section">{{ title }}</h2>
      <slot name="action" />
    </div>
    <p v-if="meta" class="mt-1 text-meta text-mute">{{ meta }}</p>
  </div>
</template>
