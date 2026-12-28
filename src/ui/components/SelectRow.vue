<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
import type { IconName } from '../icons/icons'

export interface SelectOption<T> {
  value: T
  label: string
  icon?: IconName
}
</script>

<script setup lang="ts" generic="T">
// Auswahlzeile (design-projekt.md, Formulare): the value in a row, the choice in a sheet. A single choice closes on a
// tap; several count only with "Fertig"; none of them means "Alle".
import { computed, ref, shallowRef } from 'vue'
import { t } from '../../i18n'
import AppSheet from './AppSheet.vue'
import ChoiceRow from './ChoiceRow.vue'
import PrimaryButton from './PrimaryButton.vue'
import SheetHeader from './SheetHeader.vue'
import ValueRow from './ValueRow.vue'

const props = defineProps<{
  label: string
  options: SelectOption<T>[]
  /** one value, or an array of them with multiple */
  modelValue: T | T[]
  multiple?: boolean
  /** shown for an empty multiple choice; default "Alle" */
  emptyText?: string
  /** a line below the title of the sheet; default for multiple: none chosen means all */
  hint?: string
  errors?: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T | T[]] }>()

const open = ref(false)
const draft = shallowRef<T[]>([])

const chosen = computed<T[]>(() => (props.multiple ? (props.modelValue as T[]) : [props.modelValue as T]))
const text = computed(() => {
  const names = props.options.filter((o) => chosen.value.includes(o.value)).map((o) => o.label)
  return names.length > 0 ? names.join(', ') : props.multiple ? (props.emptyText ?? t('editor_all')) : ''
})

function show() {
  draft.value = [...chosen.value]
  open.value = true
}
function pick(value: T, close: (then?: () => void) => void) {
  if (!props.multiple) {
    close(() => emit('update:modelValue', value))
    return
  }
  draft.value = draft.value.includes(value) ? draft.value.filter((v) => v !== value) : [...draft.value, value]
}
/** In the order of the options, as in files. */
function done(close: (then?: () => void) => void) {
  const result = props.options.map((o) => o.value).filter((v) => draft.value.includes(v))
  close(() => emit('update:modelValue', result))
}
</script>

<template>
  <div>
    <ValueRow :label="label" :value="text" :errors="errors" @click="show" />
    <AppSheet v-slot="{ close }" :open="open" :label="label" @close="open = false">
      <SheetHeader :title="label" :meta="hint ?? (multiple ? t('editor_all_hint') : undefined)" />
      <div :role="multiple ? 'group' : 'radiogroup'" :aria-label="label">
        <ChoiceRow
          v-for="(option, index) in options"
          :key="index"
          :label="option.label"
          :icon="option.icon"
          :multiple="multiple"
          :selected="multiple ? draft.includes(option.value) : option.value === modelValue"
          @click="pick(option.value, close)"
        />
      </div>
      <div v-if="multiple" class="border-t border-rule pt-5">
        <PrimaryButton class="w-full" @click="done(close)">{{ t('editor_done') }}</PrimaryButton>
      </div>
    </AppSheet>
  </div>
</template>
