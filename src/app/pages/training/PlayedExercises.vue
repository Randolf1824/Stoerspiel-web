<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Number, name and time of every exercise, in the order of the plan.
import { t } from '../../../i18n'
import type { PlayedExercise } from './format'

defineProps<{ exercises: PlayedExercise[] }>()
const time = (exercise: PlayedExercise) => {
  if (exercise.time === null) return t('result_not_played')
  return exercise.finished ? exercise.time : t('result_unfinished', exercise.time)
}
</script>

<template>
  <ol class="border-b border-rule">
    <li v-for="(exercise, index) in exercises" :key="index" class="flex min-h-13 gap-3 border-t border-rule py-3">
      <span class="min-w-5" :class="exercise.time === null ? 'text-mute' : 'text-accent'">{{ index + 1 }}</span>
      <!-- With a long name or large type the time goes below it. -->
      <span class="flex min-w-0 flex-1 flex-wrap self-start items-center justify-between gap-x-3">
        <span class="min-w-0 wrap-break-word" :class="exercise.time === null && 'text-mute'">{{ exercise.name }}</span>
        <span class="text-body-small text-mute">{{ time(exercise) }}</span>
      </span>
    </li>
  </ol>
</template>
