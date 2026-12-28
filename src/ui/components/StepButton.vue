<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { haptic } from '../haptics'
import { vPress } from '../press'

defineProps<{ symbol: '−' | '+'; label: string; disabled?: boolean }>()
const emit = defineEmits<{ click: [] }>()

function click() {
  haptic('tick')
  emit('click')
}
</script>

<template>
  <button
    v-press="{ scale: true }"
    type="button"
    :aria-label="label"
    :disabled="disabled"
    class="inline-flex size-14 shrink-0 items-center justify-center rounded-md border border-rule text-section
      font-normal"
    @click="click"
  >
    <span aria-hidden="true">{{ symbol }}</span>
  </button>
</template>
