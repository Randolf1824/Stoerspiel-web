<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The sound of each event (SPEC 6.5): a list of the events, behind each of them the sounds.
import { ref, watch } from 'vue'
import { SOUND_STYLES, soundOf, TONES, withSound, type SoundStyle, type Tone } from '../../../core/audio/tones'
import { t } from '../../../i18n'
import AppSheet from '../../../ui/components/AppSheet.vue'
import ChoiceRow from '../../../ui/components/ChoiceRow.vue'
import ListRow from '../../../ui/components/ListRow.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../../ui/components/SheetHeader.vue'
import { useApp } from '../../app'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { settings, training } = useApp()

const event = ref<Tone | null>(null)
watch(() => props.open, (open) => open && (event.value = null))

const TONE_KEYS: Record<Tone, string> = {
  countdown: 'tone_countdown',
  start: 'tone_start',
  warning: 'tone_warning',
  switch: 'tone_switch',
  exerciseEnd: 'tone_exercise_end',
  planEnd: 'tone_plan_end',
}

/** A tap chooses and plays; the sheet stays, so that the sounds can be compared. */
function choose(tone: Tone, style: SoundStyle) {
  // Directly from the click, so that the browser allows the sound.
  training.preview(tone, style)
  void settings.update({ sounds: withSound(settings.values.sounds, tone, style) })
}
</script>

<template>
  <AppSheet :open="open" :label="t('settings_sounds')" @close="emit('close')">
    <template v-if="event === null">
      <SheetHeader :title="t('settings_sounds')" />
      <ListRow
        v-for="tone in TONES"
        :key="tone"
        :title="t(TONE_KEYS[tone])"
        :meta="t(`sound_${soundOf(settings.values.sounds, tone)}`)"
        @click="event = tone"
      />
    </template>
    <template v-else>
      <SheetHeader :title="t(TONE_KEYS[event])" :meta="t('sound_hint')" />
      <div role="radiogroup" :aria-label="t(TONE_KEYS[event])">
        <ChoiceRow
          v-for="style in SOUND_STYLES"
          :key="style"
          :label="t(`sound_${style}`)"
          :selected="soundOf(settings.values.sounds, event) === style"
          @click="choose(event, style)"
        />
      </div>
      <PrimaryButton class="mt-4 w-full" @click="event = null">{{ t('run_done') }}</PrimaryButton>
    </template>
  </AppSheet>
</template>
