<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { computed } from 'vue'
import { FILLED_ICONS, LINE_ICONS, type IconName } from './icons'

const props = withDefaults(defineProps<{ name: IconName; size?: number; label?: string }>(), { size: 24, label: '' })
const filled = computed(() => (props.name in FILLED_ICONS ? FILLED_ICONS[props.name as keyof typeof FILLED_ICONS] : ''))
const line = computed(() => (filled.value ? '' : LINE_ICONS[props.name as keyof typeof LINE_ICONS]))
</script>

<template>
  <svg
    class="shrink-0"
    :width="size"
    :height="size"
    :viewBox="filled ? '0 0 16 16' : '0 0 24 24'"
    :fill="filled ? 'currentColor' : 'none'"
    :stroke="filled ? 'none' : 'currentColor'"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : true"
    focusable="false"
  >
    <path :d="filled || line" />
  </svg>
</template>
