<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Partner, with the suggestions as rows below it, and note; right after a training or later (SPEC 6.7).
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import type { HistoryForm, HistoryFormError } from '../../../core/history/form'
import type { HistoryEntry } from '../../../core/model'
import { t } from '../../../i18n'
import AppTextField from '../../../ui/components/AppTextField.vue'
import { vPress } from '../../../ui/press'
import { fileMessage } from '../share/issueText'
import { suggestionsFor } from './format'

const props = defineProps<{
  modelValue: HistoryForm
  /** the saved trainings, for the partners */
  entries: readonly HistoryEntry[]
  errors: readonly HistoryFormError[]
  /** counts the refused saves; each new one scrolls to the first error */
  refused: number
}>()
const emit = defineEmits<{ 'update:modelValue': [form: HistoryForm]; typed: [field: 'partner' | 'note'] }>()

const suggestions = computed(() => suggestionsFor(props.entries, props.modelValue.partner))
const error = (field: 'partner' | 'note') =>
  props.errors
    .filter((e) => e.field === field)
    .map(({ code, args }) => fileMessage({ code, args, path: '', severity: 'error' }))
    .join(' ') || false

function type(field: 'partner' | 'note', text: string) {
  emit('update:modelValue', { ...props.modelValue, [field]: text })
  emit('typed', field)
}

function choose(name: string) {
  type('partner', name)
  // Done with this field: the keyboard makes room for the rest.
  ;(document.activeElement as HTMLElement | null)?.blur()
}

const root = useTemplateRef<HTMLElement>('root')
watch(() => props.refused, async () => {
  await nextTick()
  root.value?.querySelector('[aria-invalid="true"]')?.scrollIntoView?.({ block: 'center' })
})
</script>

<template>
  <div ref="root" class="flex flex-col gap-5">
    <div>
      <AppTextField
        :model-value="modelValue.partner"
        :label="t('log_partner')"
        :error="error('partner')"
        @update:model-value="type('partner', $event)"
      />
      <ul>
        <li v-for="name in suggestions" :key="name" class="border-b border-rule">
          <button
            v-press="{ kind: 'row' }"
            type="button"
            class="flex min-h-14 w-full items-center py-3 text-left wrap-anywhere"
            @click="choose(name)"
          >
            {{ name }}
          </button>
        </li>
      </ul>
    </div>
    <AppTextField
      :model-value="modelValue.note"
      :label="t('log_note')"
      :placeholder="t('log_note_hint')"
      :error="error('note')"
      multiline
      @update:model-value="type('note', $event)"
    />
  </div>
</template>
