<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// What the lines and short forms mean (SPEC 4.5); opened in the builder and in the timer.
import { computed } from 'vue'
import { HANDS, STROKES, type Spin } from '../../core/model'
import { t } from '../../i18n'
import AppSheet from '../components/AppSheet.vue'
import SheetHeader from '../components/SheetHeader.vue'
import SpinLine from './SpinLine.vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const lines: { spin: Spin[]; text: string }[] = [
  { spin: ['top'], text: 'legend_top' },
  { spin: ['back'], text: 'legend_back' },
  { spin: [], text: 'legend_none' },
  { spin: ['side'], text: 'legend_side' },
]
const names = computed(() =>
  [
    ...HANDS.map((hand) => `${t(`diagram_hand_${hand}`)} = ${t(`hand_${hand}`)}`),
    ...STROKES.map((stroke) => `${t(`diagram_stroke_${stroke}`)} = ${t(`stroke_${stroke}`)}`),
  ].join('\n'),
)
</script>

<template>
  <AppSheet :open="open" :label="t('legend_title')" @close="emit('close')">
    <SheetHeader :title="t('legend_title')" />
    <ul>
      <li v-for="line in lines" :key="line.text" class="flex min-h-10 items-center gap-3">
        <SpinLine :spin="line.spin" />
        <span class="text-body">{{ t(line.text) }}</span>
      </li>
    </ul>
    <p class="pt-3 text-body">{{ t('legend_number') }}</p>
    <p class="pt-3 text-body">{{ t('legend_badge') }}</p>
    <p class="pt-3 text-body whitespace-pre-line">{{ names }}</p>
  </AppSheet>
</template>
