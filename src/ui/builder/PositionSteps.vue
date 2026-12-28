<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Four buttons for one point; each moves it by one step of the grid.
import type { Vec } from '../../core/diagram/geometry'
import { t } from '../../i18n'
import LabelText from '../components/LabelText.vue'
import { haptic } from '../haptics'
import { vPress } from '../press'

defineProps<{ name: string }>()
const emit = defineEmits<{ move: [by: Vec] }>()

const STEP = 5
const buttons = [
  { symbol: '←', key: 'position_left', by: { x: -STEP, y: 0 } },
  { symbol: '→', key: 'position_right', by: { x: STEP, y: 0 } },
  { symbol: '↑', key: 'position_to_b', by: { x: 0, y: STEP } },
  { symbol: '↓', key: 'position_to_a', by: { x: 0, y: -STEP } },
]

function step(by: Vec) {
  haptic('tick')
  emit('move', by)
}
</script>

<template>
  <LabelText class="pt-4 pb-2">{{ name }}</LabelText>
  <div class="flex gap-2">
    <button
      v-for="button in buttons"
      :key="button.key"
      v-press="{ scale: true }"
      type="button"
      :aria-label="t(button.key, name)"
      class="size-14 shrink-0 rounded-md border border-rule text-section font-normal"
      @click="step(button.by)"
    >
      <span aria-hidden="true">{{ button.symbol }}</span>
    </button>
  </div>
</template>
