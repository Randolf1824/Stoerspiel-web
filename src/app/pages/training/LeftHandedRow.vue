<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// A row that opens the two switches; they work at once. Only a drawing can be mirrored.
import { computed, ref, watch } from 'vue'
import type { Handedness } from '../../../core/diagram/mirror'
import type { RunView } from '../../../core/run/runState'
import { t } from '../../../i18n'
import AppSheet from '../../../ui/components/AppSheet.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../../ui/components/SheetHeader.vue'
import SwitchRow from '../../../ui/components/SwitchRow.vue'
import Icon from '../../../ui/icons/Icon.vue'
import { vPress } from '../../../ui/press'

const props = defineProps<{ view: RunView }>()
const emit = defineEmits<{ change: [exerciseId: string, hands: Handedness] }>()

const exercise = computed(() => (props.view.exercise?.diagram ? props.view.exercise : null))
/** which exercise the sheet was opened for: it closes when the training moves on */
const openFor = ref<string | null>(null)
watch(() => exercise.value?.id, () => (openFor.value = null))

const value = computed(() => {
  const { leftA, leftB } = props.view.leftHanded
  if (leftA && leftB) return t('left_handed_both')
  if (leftA) return t('left_handed_a')
  return leftB ? t('left_handed_b') : t('left_handed_none')
})

function set(hands: Partial<Handedness>) {
  if (exercise.value) emit('change', exercise.value.id, { ...props.view.leftHanded, ...hands })
}
</script>

<template>
  <div>
    <button
      v-if="exercise"
      v-press="{ kind: 'row' }"
      type="button"
      class="flex min-h-14 w-full items-center gap-2 border-t border-rule text-left"
      @click="openFor = exercise.id"
    >
      <span class="min-w-0 flex-1 text-body">{{ t('left_handed') }}</span>
      <span class="text-body-small text-mute">{{ value }}</span>
      <Icon name="chevron" :size="20" class="text-mute" />
    </button>
    <AppSheet
      v-slot="{ close }"
      :open="exercise !== null && openFor === exercise.id"
      :label="t('left_handed')"
      @close="openFor = null"
    >
      <SheetHeader :title="t('left_handed')" :meta="exercise?.name" />
      <SwitchRow
        :model-value="view.leftHanded.leftA"
        :label="t('left_handed_player', 'A')"
        @update:model-value="set({ leftA: $event })"
      />
      <SwitchRow
        :model-value="view.leftHanded.leftB"
        :label="t('left_handed_player', 'B')"
        @update:model-value="set({ leftB: $event })"
      />
      <PrimaryButton class="mt-4 w-full" @click="close()">{{ t('run_done') }}</PrimaryButton>
    </AppSheet>
  </div>
</template>
