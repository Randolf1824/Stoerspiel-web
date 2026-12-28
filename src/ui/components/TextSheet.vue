<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { ref, watch } from 'vue'
import { t } from '../../i18n'
import AppSheet from './AppSheet.vue'
import AppTextField from './AppTextField.vue'
import PrimaryButton from './PrimaryButton.vue'
import SheetTextButton from './SheetTextButton.vue'

const props = defineProps<{
  open: boolean
  label: string
  value: string
  multiline?: boolean
  placeholder?: string
  /** an error text for what cannot be taken over, or null */
  validate?: (text: string) => string | null
}>()
const emit = defineEmits<{ done: [value: string]; close: [] }>()

const draft = ref('')
const error = ref('')
watch(
  () => props.open,
  (open) => {
    if (!open) return
    draft.value = props.value
    error.value = ''
  },
  { immediate: true },
)

function done(close: (then?: () => void) => void) {
  const found = props.validate?.(draft.value) ?? null
  if (found !== null) {
    error.value = found
    return
  }
  close(() => emit('done', draft.value))
}
</script>

<template>
  <!-- A text to write in a sheet; it counts only with "Done". -->
  <AppSheet v-slot="{ close }" :open="open" :label="label" @close="emit('close')">
    <AppTextField
      v-model="draft"
      :label="label"
      :multiline="multiline"
      :placeholder="placeholder"
      :error="error"
      autofocus
      @enter="done(close)"
    />
    <PrimaryButton class="mt-6 w-full" haptics="confirm" @click="done(close)">{{ t('editor_done') }}</PrimaryButton>
    <SheetTextButton @click="close()">{{ t('editor_cancel') }}</SheetTextButton>
  </AppSheet>
</template>
