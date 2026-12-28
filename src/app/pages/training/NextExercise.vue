<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// "Up next". In a pause the exercise that comes is the one to read about.
import type { RunExercise } from '../../../core/run/runState'
import { t } from '../../../i18n'

const props = defineProps<{ exercise: RunExercise; description?: boolean }>()
const meta = () =>
  [t(`category_${props.exercise.category}`), props.exercise.switch ? 'A ⇄ B' : null, props.exercise.duration]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <div class="min-w-0 wrap-break-word">
    <p class="text-label text-mute">{{ t('run_next') }}</p>
    <p class="text-next">{{ exercise.name }}</p>
    <p class="text-body-small text-mute">{{ meta() }}</p>
    <p v-if="description && exercise.description" class="mt-3 text-body-small whitespace-pre-line">
      {{ exercise.description }}
    </p>
  </div>
</template>
