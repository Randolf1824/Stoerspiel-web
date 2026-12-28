<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The timer (SPEC 6.5, 11.3; RunScreen.kt). Shown while useApp().training.view is not null. Upright it is one column;
// wider than high (a turned phone, a desktop) the drawing stands beside the rest.
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import type { Handedness } from '../../core/diagram/mirror'
import { t } from '../../i18n'
import AppDialog from '../../ui/components/AppDialog.vue'
import PrimaryButton from '../../ui/components/PrimaryButton.vue'
import LegendSheet from '../../ui/diagram/LegendSheet.vue'
import { useElementSize } from '../../ui/diagram/useElementSize'
import { dismissSnackbar } from '../../ui/snackbar'
import { useApp } from '../app'
import { wholeSeconds } from './training/format'
import LeftHandedRow from './training/LeftHandedRow.vue'
import NextExercise from './training/NextExercise.vue'
import PlayerBadge from './training/PlayerBadge.vue'
import RunControls from './training/RunControls.vue'
import RunDrawing from './training/RunDrawing.vue'
import RunHeader from './training/RunHeader.vue'
import RunMiddle from './training/RunMiddle.vue'
import { farTimeSize, isLargeType, ROOMY_HEIGHT, tallTimerSize, timerSize } from './training/runLayout'

/** the widest the screen gets; beyond it the parts would drift apart */
const MAX_WIDTH = 1280
const TALL_WIDTH = 608

const { training } = useApp()
const view = computed(() => training.view.value)

const far = ref(false)
const stopAsked = ref(false)
const legend = ref(false)

const root = useTemplateRef<HTMLElement>('root')
const size = useElementSize(root)
const wide = computed(() => size.value.width > size.value.height)
const roomy = computed(() => wide.value && size.value.height >= ROOMY_HEIGHT)
// A message from before, such as of an import, must not lie over "Pause".
onMounted(dismissSnackbar)
const scale = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16
const large = isLargeType(scale)

/** of the side that holds the time when turned: 1.4 of 2.4 parts beside the drawing */
// A large window without a drawing has one column in the middle; a turned phone keeps the layout of the app.
const alone = computed(() => roomy.value && !drawing.value)
const column = computed(() => alone.value
  ? Math.min(size.value.width, TALL_WIDTH) - 32
  : ((Math.min(size.value.width, MAX_WIDTH) - 52) * 1.4) / 2.4)
const time = computed(() => {
  if (wide.value) {
    return timerSize({ column: column.value, height: size.value.height, pause: view.value?.phase === 'pause', scale })
  }
  return tallTimerSize((Math.min(size.value.width || 412, TALL_WIDTH)) - 48, scale)
})
const farTime = computed(() => farTimeSize((size.value.width || 412) - 48, (size.value.height || 800) - 48))
const farText = computed(() => {
  const current = view.value
  if (!current) return ''
  return current.phase === 'countdown' ? wholeSeconds(current.remaining) : current.remaining
})
// The next exercise stands beside the controls only where "Pause" keeps room for its word.
const beside = computed(() =>
  !roomy.value && view.value?.phase !== 'pause' && column.value >= 168 + 140 * scale + 160)
/** in a pause the exercise that comes is the one to read about */
const next = computed(() => (view.value?.phase === 'pause' ? view.value.exercise : view.value?.next) ?? null)
const drawing = computed(() => {
  const diagram = view.value?.exercise?.diagram
  return diagram ? JSON.stringify(diagram) : null
})

const leftHanded = (exerciseId: string, hands: Handedness) => training.setLeftHanded(exerciseId, hands)

function stop() {
  stopAsked.value = false
  training.stop()
}
</script>

<template>
  <div
    ref="root"
    class="h-full w-full overflow-hidden bg-bg pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)]
      pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
  >
    <template v-if="view">
      <!-- Readable from 2 to 3 m: player, time, name and pause. -->
      <div v-if="far" class="flex h-full flex-col items-center justify-center-safe overflow-y-auto p-6 text-center">
        <template v-if="view.player">
          <PlayerBadge :player="view.player" :size="64" />
          <span class="sr-only">{{ t('run_player', view.player) }}</span>
        </template>
        <button
          type="button"
          data-time
          class="rounded-md font-normal whitespace-nowrap tracking-[-0.02em]"
          :style="{ fontSize: `${farTime}px`, lineHeight: 1.05 }"
          :aria-label="`${farText}, ${t('run_all_controls')}`"
          :title="t('run_all_controls')"
          @click="far = false"
        >{{ farText }}</button>
        <p class="pb-6 text-card-title wrap-break-word">{{ view.exercise?.name }}</p>
        <PrimaryButton
          class="w-full max-w-140"
          size="control"
          :icon="view.paused ? 'play' : 'pause'"
          @click="view.paused ? training.resume() : training.pause()"
        >
          {{ t(view.paused ? 'run_resume' : 'run_pause') }}
        </PrimaryButton>
      </div>

      <div v-else-if="wide" class="mx-auto flex h-full gap-5 p-4" :class="alone ? 'max-w-152' : 'max-w-320'">
        <div v-if="!alone" class="flex min-h-0 min-w-0 flex-1 basis-0 flex-col">
          <RunDrawing
            v-if="drawing"
            class="min-h-0 w-full flex-1"
            :json="drawing"
            :paused="view.paused"
            @legend="legend = true"
          />
        </div>
        <div class="flex min-h-0 min-w-0 flex-[1.4] basis-0 flex-col">
          <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <RunHeader :view="view" @stop="stopAsked = true" />
            <RunMiddle
              :view="view"
              wide
              :large="large"
              :roomy="roomy"
              :time-size="time"
              @far="far = true"
            />
            <!-- In a pause there is a description to read; it needs the width. -->
            <NextExercise v-if="!beside && next" class="pt-3" :exercise="next" :description="view.phase === 'pause'" />
            <LeftHandedRow class="mt-auto pt-3" :view="view" @change="leftHanded" />
          </div>
          <div class="flex items-center gap-4 pt-3">
            <RunControls
              class="min-w-0 flex-1"
              :view="view"
              wide
              @pause="training.pause()"
              @resume="training.resume()"
              @skip="training.skip()"
              @restart="training.restart()"
            />
            <NextExercise v-if="beside && next" class="max-w-40" :exercise="next" />
          </div>
        </div>
      </div>

      <div v-else class="mx-auto flex h-full max-w-152 flex-col px-6">
        <div class="min-h-0 flex-1 overflow-y-auto">
          <RunHeader :view="view" @stop="stopAsked = true" />
          <RunMiddle :view="view" :wide="false" :large="large" :time-size="time" @far="far = true" />
          <!-- Beside the drawing the words would be broken with large type: what comes stands below it. -->
          <div class="flex gap-4 pt-5 pb-3" :class="large && 'flex-col items-center'">
            <RunDrawing
              v-if="drawing"
              class="h-66 w-[170px] shrink-0"
              :json="drawing"
              :paused="view.paused"
              @legend="legend = true"
            />
            <NextExercise v-if="next" class="flex-1" :exercise="next" :description="view.phase === 'pause'" />
          </div>
          <LeftHandedRow :view="view" @change="leftHanded" />
        </div>
        <RunControls
          class="py-4"
          :view="view"
          :wide="false"
          @pause="training.pause()"
          @resume="training.resume()"
          @skip="training.skip()"
          @restart="training.restart()"
        />
      </div>

      <AppDialog
        :open="stopAsked"
        :title="t('run_stop_title')"
        :confirm-text="t('run_stop')"
        :cancel-text="t('run_keep_going')"
        @confirm="stop"
        @cancel="stopAsked = false"
      >
        {{ t('run_stop_text', view.number, view.count) }}
      </AppDialog>
      <LegendSheet :open="legend" @close="legend = false" />
    </template>
  </div>
</template>
