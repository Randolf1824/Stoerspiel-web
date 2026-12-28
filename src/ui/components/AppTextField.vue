<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { computed, useId } from 'vue'
import { t } from '../../i18n'
import Notice from './Notice.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string
    label: string
    multiline?: boolean
    placeholder?: string
    /** a text is shown below the field, true only marks it */
    error?: string | boolean
    hint?: string
    type?: string
    inputmode?: 'text' | 'numeric' | 'decimal' | 'search' | 'url' | 'none'
    maxlength?: number
    disabled?: boolean
    autofocus?: boolean
  }>(),
  { placeholder: undefined, error: false, hint: undefined, type: 'text', inputmode: undefined, maxlength: undefined },
)
const emit = defineEmits<{ 'update:modelValue': [value: string]; enter: [] }>()

const id = useId()
const message = computed(() => (typeof props.error === 'string' && props.error !== '' ? props.error : ''))
const invalid = computed(() => Boolean(props.error))
const describedBy = computed(() => (invalid.value || props.hint ? `${id}-help` : undefined))

function input(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement | HTMLTextAreaElement).value)
}
</script>

<template>
  <div :class="disabled && 'opacity-38'">
    <label :for="id" class="mb-2 block text-label text-mute">{{ label }}</label>
    <component
      :is="multiline ? 'textarea' : 'input'"
      :id="id"
      :value="modelValue"
      :type="multiline ? undefined : type"
      :rows="multiline ? 4 : undefined"
      :inputmode="inputmode"
      :maxlength="maxlength"
      :placeholder="placeholder"
      :disabled="disabled"
      :data-autofocus="autofocus ? '' : undefined"
      :aria-invalid="invalid || undefined"
      :aria-describedby="describedBy"
      class="block w-full rounded-md bg-transparent px-4 py-3.5 text-body text-ink outline-none
        placeholder:text-mute focus:border-ink focus:shadow-[inset_0_0_0_0.5px_currentColor]"
      :class="[
        multiline ? 'min-h-26 resize-y' : 'min-h-13',
        invalid ? 'border border-ink shadow-[inset_0_0_0_0.5px_currentColor]' : 'border border-rule',
      ]"
      @input="input"
      @keydown.enter="!multiline && emit('enter')"
    />
    <div v-if="invalid || hint" :id="`${id}-help`">
      <Notice v-if="invalid" :class="!message && 'sr-only'">{{ message || t('field_invalid') }}</Notice>
      <p v-if="hint" class="pt-1 text-meta text-mute">{{ hint }}</p>
    </div>
  </div>
</template>
