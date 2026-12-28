<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Hand and stroke of one box on the table (SPEC 6.3). Without `index` it is a new one, which is only placed with
// "Apply"; at least one of the two has to be chosen. Mount one per box.
import { computed, ref, shallowRef } from 'vue'
import {
  addStroke, changeStroke, deleteItem, select, shiftedStroke, type DiagramEdit,
} from '../../core/diagram/edit'
import type { Bounds, Vec } from '../../core/diagram/geometry'
import { HANDS, STROKES, type Hand, type Stroke } from '../../core/model'
import { t } from '../../i18n'
import AppSheet from '../components/AppSheet.vue'
import ChoiceRow from '../components/ChoiceRow.vue'
import IconButton from '../components/IconButton.vue'
import LabelText from '../components/LabelText.vue'
import PrimaryButton from '../components/PrimaryButton.vue'
import Segments from '../components/Segments.vue'
import SheetHeader from '../components/SheetHeader.vue'
import PositionSection from './PositionSection.vue'
import PositionSteps from './PositionSteps.vue'

const props = defineProps<{ edit: DiagramEdit; index?: number; view: Bounds }>()
const emit = defineEmits<{ change: [edit: DiagramEdit] }>()

const old = props.index === undefined ? undefined : props.edit.diagram.strokes[props.index]
const hand = ref<Hand | undefined>(old?.hand)
const stroke = ref<Stroke | undefined>(old?.stroke)
const pos = shallowRef(old?.pos ?? props.edit.placing)
const hands = computed(() => HANDS.map((value) => ({ value: value as Hand | '', label: t(`hand_${value}`) })))

// A second tap on the chosen hand takes it away again: the hand is optional.
const chooseHand = (value: Hand | '') => (hand.value = value === hand.value || value === '' ? undefined : value)
const shift = (by: Vec) => {
  if (pos.value) pos.value = shiftedStroke(pos.value, by, props.view)
}

// The sheet reports its closing also after "Apply" or "Delete"; that must not undo them.
let finished = false
function finish(result: DiagramEdit) {
  finished = true
  emit('change', result)
}
function dismissed() {
  if (!finished) emit('change', select(props.edit, null))
}
function apply(): DiagramEdit {
  if (props.index === undefined) {
    return addStroke({ ...props.edit, placing: pos.value }, hand.value, stroke.value)
  }
  return select(changeStroke(props.edit, props.index, hand.value, stroke.value, pos.value ?? undefined), null)
}
</script>

<template>
  <AppSheet open :label="t('stroke_title')" @close="dismissed">
    <template #default="{ close }">
      <SheetHeader :title="t('stroke_title')" />
      <LabelText class="pb-2">{{ t('arrow_hand') }}</LabelText>
      <Segments :options="hands" :model-value="hand ?? ''" :label="t('arrow_hand')" @update:model-value="chooseHand" />
      <LabelText class="pt-4 pb-2">{{ t('arrow_stroke') }}</LabelText>
      <div role="radiogroup" :aria-label="t('arrow_stroke')">
        <ChoiceRow
          v-for="choice in [undefined, ...STROKES]"
          :key="choice ?? 'none'"
          :label="choice ? t(`stroke_${choice}`) : t('arrow_not_given')"
          :selected="choice === stroke"
          @click="stroke = choice"
        />
      </div>
      <PositionSection>
        <PositionSteps :name="t('position_stroke')" @move="shift" />
      </PositionSection>
      <div class="flex items-center gap-3 pt-3">
        <IconButton
          v-if="index !== undefined"
          icon="bin"
          size="lg"
          :label="t('stroke_delete')"
          @click="close(() => finish(deleteItem(props.edit, { type: 'stroke', index: index! })))"
        />
        <PrimaryButton
          class="flex-1"
          haptics="confirm"
          :disabled="!hand && !stroke"
          @click="close(() => finish(apply()))"
        >
          {{ t('entry_apply') }}
        </PrimaryButton>
      </div>
    </template>
  </AppSheet>
</template>
