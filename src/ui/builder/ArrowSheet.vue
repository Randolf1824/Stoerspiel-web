<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The settings of one arrow (SPEC 6.3). What is chosen counts only with "Apply", as one step; closing the sheet in
// any other way drops it and keeps the arrow. Mount one per arrow.
import { computed, shallowRef } from 'vue'
import { balls, LAST_BALL, withBalls } from '../../core/balls'
import { changeArrow, deleteItem, move, select, toggleSpin, type DiagramEdit, type Grip } from '../../core/diagram/edit'
import { ballLabel, type Bounds, type Vec } from '../../core/diagram/geometry'
import { SPINS, type Arrow } from '../../core/model'
import { t } from '../../i18n'
import AppSheet from '../components/AppSheet.vue'
import AppSwitch from '../components/AppSwitch.vue'
import IconButton from '../components/IconButton.vue'
import LabelText from '../components/LabelText.vue'
import PrimaryButton from '../components/PrimaryButton.vue'
import SheetHeader from '../components/SheetHeader.vue'
import StepButton from '../components/StepButton.vue'
import SpinLine from '../diagram/SpinLine.vue'
import { haptic } from '../haptics'
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'
import PositionSection from './PositionSection.vue'
import PositionSteps from './PositionSteps.vue'

const props = defineProps<{ edit: DiagramEdit; index: number; view: Bounds }>()
const emit = defineEmits<{ change: [edit: DiagramEdit] }>()

const MAX_TIMES = 10
const MIN_OFFERED = 6
const GRIPS: { grip: Grip; name: string }[] = [
  { grip: 'from', name: 'position_start' },
  { grip: 'to', name: 'position_end' },
]

const draft = shallowRef(props.edit)
const arrow = computed(() => draft.value.diagram.arrows[props.index])
const offered = computed(() => {
  const highest = Math.max(0, ...draft.value.diagram.arrows.flatMap((a) => balls(a)))
  return Math.min(Math.max(MIN_OFFERED, highest + 2), LAST_BALL)
})
const title = computed(() => {
  const found = arrow.value
  return found?.n === undefined ? t('arrow_title_plain') : t('arrow_title', ballLabel(found)!)
})

const change = (changed: (arrow: Arrow) => Arrow) => (draft.value = changeArrow(draft.value, props.index, changed))
const item = () => ({ type: 'arrow' as const, index: props.index })

function toggleBall(number: number) {
  const chosen = balls(arrow.value!)
  const next = chosen.includes(number) ? chosen.filter((n) => n !== number) : [...chosen, number]
  // One stays: an arrow in a numbered drawing is some ball.
  if (next.length >= 1 && next.length <= MAX_TIMES) change((a) => withBalls(a, next))
}

const stepTimes = (by: number) =>
  change((a) => ({ ...a, times: Math.min(Math.max(a.times + by, 1), MAX_TIMES) }))

function toggleBoth() {
  haptic('toggle')
  change((a) => ({ ...a, both: !a.both }))
}

const shift = (grip: Grip, by: Vec) => (draft.value = move(draft.value, item(), grip, by, props.view))

// The sheet reports its closing also after "Apply" or "Delete"; that must not undo them.
let finished = false
function finish(result: DiagramEdit) {
  finished = true
  emit('change', result)
}
function dismissed() {
  if (!finished) emit('change', select(props.edit, null))
}
function apply() {
  const chosen = arrow.value!
  return select(changeArrow(props.edit, props.index, () => chosen), null)
}
</script>

<template>
  <AppSheet open :label="title" @close="dismissed">
    <template #default="{ close }">
      <template v-if="arrow">
        <SheetHeader :title="title" :meta="t('arrow_player', arrow.from.y > 0 ? 'B' : 'A')" />
        <div v-if="arrow.n === undefined" class="flex min-h-18 items-center gap-2">
          <span class="flex-1 text-body">{{ t('arrow_times') }}</span>
          <StepButton symbol="−" :label="t('arrow_times_less')" :disabled="arrow.times <= 1" @click="stepTimes(-1)" />
          <span class="min-w-14 text-center text-counter">{{ arrow.times }}×</span>
          <StepButton
            symbol="+"
            :label="t('arrow_times_more')"
            :disabled="arrow.times >= MAX_TIMES"
            @click="stepTimes(1)"
          />
        </div>
        <template v-else>
          <LabelText class="pb-2">{{ t('arrow_balls') }}</LabelText>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="number in offered"
              :key="number"
              v-press
              type="button"
              role="checkbox"
              :aria-checked="balls(arrow).includes(number)"
              :aria-label="t('arrow_ball', number)"
              class="size-12 rounded-md border text-counter"
              :class="balls(arrow).includes(number) ? 'border-button-bg bg-button-bg text-button-fg' : 'border-rule'"
              @click="toggleBall(number)"
            >
              {{ number }}
            </button>
          </div>
        </template>
        <button
          v-press="{ kind: 'row' }"
          type="button"
          role="switch"
          :aria-checked="arrow.both"
          class="flex min-h-14 w-full items-center gap-3 text-left"
          @click="toggleBoth"
        >
          <span class="flex-1 text-body">{{ t('arrow_both') }}</span>
          <AppSwitch :checked="arrow.both" />
        </button>
        <LabelText class="pt-4 pb-2">{{ t('arrow_spin') }}</LabelText>
        <div class="flex gap-2">
          <button
            v-for="spin in SPINS"
            :key="spin"
            v-press
            type="button"
            role="checkbox"
            :aria-checked="arrow.spin.includes(spin)"
            :aria-label="t(`spin_${spin}`)"
            class="flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-1 rounded-md p-2"
            :class="arrow.spin.includes(spin) ? 'border-[1.5px] border-ink' : 'border border-rule'"
            @click="draft = toggleSpin(draft, index, spin)"
          >
            <SpinLine :spin="[spin]" />
            <span class="flex items-center gap-1 text-body-small">
              <Icon v-if="arrow.spin.includes(spin)" name="check" :size="14" />{{ t(`spin_${spin}`) }}
            </span>
          </button>
        </div>
        <p class="pt-1 text-meta text-mute">{{ t('spin_exclusive') }}</p>
        <PositionSection>
          <PositionSteps v-for="end in GRIPS" :key="end.grip" :name="t(end.name)" @move="shift(end.grip, $event)" />
        </PositionSection>
        <div class="flex items-center gap-3 pt-3">
          <IconButton
            icon="bin"
            size="lg"
            :label="t('arrow_delete')"
            @click="close(() => finish(deleteItem(props.edit, item())))"
          />
          <PrimaryButton class="flex-1" haptics="confirm" @click="close(() => finish(apply()))">
            {{ t('entry_apply') }}
          </PrimaryButton>
        </div>
      </template>
    </template>
  </AppSheet>
</template>
