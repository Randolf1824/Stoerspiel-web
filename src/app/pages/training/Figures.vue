<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Active time beside the counted exercises, on the table.
import { computed } from 'vue'
import { t, tn } from '../../../i18n'
import FiguresTable from '../../../ui/components/FiguresTable.vue'
import type { TrainingFacts } from './format'

const props = defineProps<{ facts: TrainingFacts }>()
const details = computed<[string, string][]>(() => {
  const { completed, total, skipped } = props.facts
  const counted: [string, string] = [String(completed), tn('result_of_exercises', total)]
  return skipped === null ? [counted] : [counted, [String(skipped), t('result_skipped')]]
})
</script>

<template>
  <FiguresTable :figure="facts.activeTime" :figure-label="t('result_active_time')" :details="details" />
</template>
