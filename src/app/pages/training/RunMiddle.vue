<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// What changes with the phase: title, player and time.
import { computed } from 'vue'
import type { RunView } from '../../../core/run/runState'
import { t } from '../../../i18n'
import Fade from './Fade.vue'
import PlayerBadge from './PlayerBadge.vue'
import { wholeSeconds } from './format'

const props = defineProps<{
  view: RunView
  /** turned sideways or a desktop: there is less height */
  wide: boolean
  large: boolean
  /** a large window, which has room for what a turned phone leaves out */
  roomy?: boolean
  /** font size of the time in px */
  timeSize: number
}>()
const emit = defineEmits<{ far: [] }>()

const title = computed(() => {
  if (props.view.phase === 'countdown') return t('run_get_ready')
  return props.view.phase === 'pause' ? t('run_pause_title') : (props.view.exercise?.name ?? '')
})
const below = computed(() => {
  const exercise = props.view.exercise
  if (!exercise || props.view.phase === 'pause') return ''
  return props.view.phase === 'countdown' ? exercise.name : t(`category_${exercise.category}`)
})
const time = computed(() =>
  props.view.phase === 'countdown' ? wholeSeconds(props.view.remaining) : props.view.remaining)
const total = computed(() => {
  const { phase, phaseTotal, exercise } = props.view
  if (phase === 'countdown') return t('run_seconds')
  return t(phase === 'run' && exercise?.switch ? 'run_of_per_player' : 'run_of', phaseTotal)
})
const thenB = computed(() => props.view.phase === 'run' && props.view.player === 'A' && props.view.exercise?.switch)
const playerText = computed(() =>
  t(props.view.phase === 'countdown' ? 'run_player_begins' : 'run_player', props.view.player ?? ''))
/** turned, the name of the player only fits beside the title in the countdown */
const short = computed(() => props.wide && (props.view.phase !== 'countdown' || props.large))
</script>

<template>
  <!-- Turned and with large type the time comes first: the title gives way below it, never the time. -->
  <div class="flex flex-col" :class="wide && large && 'flex-col-reverse'">
    <div :class="wide ? 'flex items-center gap-3 pt-2' : 'pt-5'">
      <Fade :state="title" :class="!wide && 'w-full'">
        <h1
          class="wrap-break-word"
          :class="wide ? 'text-card-title' : 'text-[length:min(var(--text-title),10vw)] leading-[1.15] font-[640]'"
        >{{ title }}</h1>
      </Fade>
      <p v-if="!wide && below" class="text-body-small text-mute">{{ below }}</p>
      <div v-if="view.player" class="flex shrink-0 items-center gap-3" :class="!wide && 'pt-4'">
        <Fade :state="view.player">
          <PlayerBadge :player="view.player" :size="short ? 30 : 34" />
        </Fade>
        <span :class="short ? 'sr-only' : 'text-body'">{{ playerText }}</span>
        <span v-if="thenB" class="text-body-small text-mute">{{ t('run_then_b') }}</span>
      </div>
    </div>
    <!-- Turned there is no room for it; a large window has it. -->
    <p v-if="wide && roomy && below" class="pt-1 text-body text-mute wrap-break-word">{{ below }}</p>
    <div :class="wide && view.phase === 'pause' && !large ? 'flex items-baseline gap-3' : ''">
      <button
        type="button"
        data-time
        class="block rounded-md font-normal whitespace-nowrap tracking-[-0.02em]"
        :style="{ fontSize: `${timeSize}px`, lineHeight: 1.05 }"
        :aria-label="`${time}, ${t('run_large_view')}`"
        :title="t('run_large_view')"
        @click="emit('far')"
      >{{ time }}</button>
      <!-- The additional line gives way to large type when turned (design system, Sonderfälle). -->
      <p v-if="!(wide && large)" class="text-body-small text-mute">{{ total }}</p>
    </div>
  </div>
</template>
