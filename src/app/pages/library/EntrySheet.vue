<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The settings of one entry (EinstellSheet, SPEC 6.4; EntrySheet.kt of the app). It works on a draft that counts
// only with "Apply".
import { computed, ref, shallowRef, watch } from 'vue'
import { DURATION_RANGES, formatDuration } from '../../../core/duration'
import type { Handedness } from '../../../core/diagram/mirror'
import { MAX_SECONDS, MIN_SECONDS, STEP_SECONDS, typingError } from '../../../core/editing/durationStepper'
import {
  stepEntryDuration, stepPause, typeEntryDuration, typePause, withPlayerSwitch, type PlanForm,
} from '../../../core/editing/planForm'
import { clockTime } from '../../../core/library/library'
import type { Exercise } from '../../../core/model'
import { t } from '../../../i18n'
import AppSheet from '../../../ui/components/AppSheet.vue'
import IconButton from '../../../ui/components/IconButton.vue'
import Notice from '../../../ui/components/Notice.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../../ui/components/SheetHeader.vue'
import SheetTextButton from '../../../ui/components/SheetTextButton.vue'
import Stepper from '../../../ui/components/Stepper.vue'
import SwitchRow from '../../../ui/components/SwitchRow.vue'
import TextSheet from '../../../ui/components/TextSheet.vue'
import { errorMessage } from './errorTexts'

export interface EntryDraft {
  index: number
  form: PlanForm
  hands: Handedness
}

const props = defineProps<{
  open: boolean
  /** stays while the sheet slides out */
  draft: EntryDraft
  exercises: ReadonlyMap<string, Exercise>
}>()
const emit = defineEmits<{
  change: [draft: EntryDraft]
  apply: []
  remove: []
  edit: [exerciseId: string]
  close: []
}>()

const entry = computed(() => props.draft.form.entries[props.draft.index])
const exercise = computed(() => props.exercises.get(entry.value?.exercise ?? ''))
const duration = computed(() => entry.value?.duration ?? exercise.value?.duration ?? null)
const players = computed(() => entry.value?.playerSwitch ?? exercise.value?.playerSwitch ?? false)
const changed = computed(() => exercise.value !== undefined && entry.value?.duration !== undefined)
const pause = computed(() => entry.value?.pauseAfter ?? 0)
const last = computed(() => props.draft.index === props.draft.form.entries.length - 1)
const total = computed(() => (duration.value === null || !exercise.value
  ? null
  : clockTime(duration.value * (players.value ? 2 : 1) + (last.value ? 0 : pause.value))))

const form = (next: PlanForm) => emit('change', { ...props.draft, form: next })

const timeError = shallowRef<string | null>(null)
const pauseError = shallowRef<string | null>(null)
watch(() => props.open, () => {
  timeError.value = null
  pauseError.value = null
})

const range = DURATION_RANGES.training
const message = (code: string | null) => (code
  ? [errorMessage(code, { min: formatDuration(range.min), max: formatDuration(range.max) })]
  : [])

// The stepper only tells the new value; the steps themselves are those of the form.
const step = (next: number, now: number) => (next > now ? STEP_SECONDS : -STEP_SECONDS)

function stepDurationBy(next: number) {
  timeError.value = null
  form(stepEntryDuration(props.draft.form, props.draft.index, step(next, duration.value ?? 0), props.exercises))
}

function stepPauseBy(next: number) {
  pauseError.value = null
  form(stepPause(props.draft.form, props.draft.index, step(next, pause.value)))
}

const typing = ref<'duration' | 'pause' | null>(null)
const typed = computed(() => {
  if (typing.value === 'duration') return duration.value === null ? '' : clockTime(duration.value)
  return pause.value ? clockTime(pause.value) : ''
})

function type(text: string) {
  if (typing.value === 'duration') {
    const next = typeEntryDuration(props.draft.form, props.draft.index, text, props.exercises)
    timeError.value = next ? null : typingError(text)
    if (next) form(next)
  } else {
    const next = typePause(props.draft.form, props.draft.index, text)
    pauseError.value = next ? null : typingError(text)
    if (next) form(next)
  }
}

function switchPlayers(on: boolean) {
  form(withPlayerSwitch(props.draft.form, props.draft.index, on, props.exercises))
}

const leftHanded = (player: 'leftA' | 'leftB', value: boolean) =>
  emit('change', { ...props.draft, hands: { ...props.draft.hands, [player]: value } })

const PLAYERS = [['leftA', 'A'], ['leftB', 'B']] as const
</script>

<template>
  <AppSheet v-slot="{ close }" :open="open" :label="exercise?.name ?? entry?.exercise ?? ''" @close="emit('close')">
    <SheetHeader
      :title="exercise?.name ?? entry?.exercise ?? ''"
      :label="t('entry_label', draft.index + 1, draft.form.entries.length)"
      :meta="exercise
        ? t(exercise.playerSwitch ? 'entry_default_switch' : 'entry_default_single', clockTime(exercise.duration))
        : undefined"
    >
      <template v-if="exercise" #action>
        <!-- The sheet slides out first, or it would lie over the editor of the exercise. -->
        <IconButton
          icon="pencil"
          :label="t('editor_title_edit')"
          data-edit
          @click="close(() => emit('edit', exercise!.id))"
        />
      </template>
    </SheetHeader>
    <Notice v-if="!exercise">{{ t('plan_entry_missing') }}</Notice>
    <template v-else>
      <div class="border-t border-rule" data-duration>
        <Stepper
          inline
          :label="t('editor_duration')"
          :model-value="duration"
          :min="MIN_SECONDS"
          :max="MAX_SECONDS"
          :note="changed ? t('entry_changed', clockTime(exercise.duration)) : t('entry_default')"
          :note-highlighted="changed"
          :errors="message(timeError)"
          @update:model-value="stepDurationBy"
          @type="typing = 'duration'"
        />
      </div>
      <SwitchRow
        :model-value="players"
        :label="t('editor_player_switch_title')"
        :meta="t(players ? 'entry_switch_on' : 'entry_switch_off')"
        data-switch
        @update:model-value="switchPlayers"
      />
    </template>
    <template v-if="exercise?.diagram">
      <SwitchRow
        v-for="[key, player] in PLAYERS"
        :key="key"
        :model-value="draft.hands[key]"
        :label="t('left_handed_player', player)"
        :data-left="player"
        @update:model-value="leftHanded(key, $event)"
      />
    </template>
    <div class="border-t border-rule" data-pause>
      <Stepper
        inline
        :label="t('entry_pause')"
        :model-value="pause"
        :display="pause ? clockTime(pause) : t('entry_pause_none')"
        :min="0"
        :max="MAX_SECONDS"
        :less-label="t('entry_pause_less')"
        :more-label="t('entry_pause_more')"
        :errors="message(pauseError)"
        @update:model-value="stepPauseBy"
        @type="typing = 'pause'"
      />
    </div>
    <Notice v-if="last">{{ t('entry_pause_last') }}</Notice>
    <p v-if="total" class="flex justify-between pt-3 text-meta text-mute">
      <span>{{ t('entry_total') }}</span><span>{{ total }}</span>
    </p>
    <PrimaryButton class="mt-3 w-full" haptics="confirm" data-apply @click="close(() => emit('apply'))">
      {{ t('entry_apply') }}
    </PrimaryButton>
    <SheetTextButton data-remove @click="close(() => emit('remove'))">{{ t('entry_remove') }}</SheetTextButton>
    <TextSheet
      :open="typing !== null"
      :label="t(typing === 'pause' ? 'entry_pause' : 'editor_duration')"
      :value="typed"
      :placeholder="t('editor_duration_hint')"
      @done="type"
      @close="typing = null"
    />
  </AppSheet>
</template>
