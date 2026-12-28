<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
withDefaults(defineProps<{ level?: 1 | 2 | 3; variant?: 'display' | 'title' | 'card-title' | 'section' }>(), {
  level: 2,
  variant: 'section',
})
</script>

<template>
  <component
    :is="`h${level}`"
    :class="{
      'text-display': variant === 'display',
      'text-title': variant === 'title',
      'text-card-title': variant === 'card-title',
      'text-section': variant === 'section',
    }"
  >
    <slot />
  </component>
</template>
