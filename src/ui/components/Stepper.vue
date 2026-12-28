<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../../i18n'
import Notice from './Notice.vue'
import StepButton from './StepButton.vue'
import TextSheet from './TextSheet.vue'

const props = withDefaults(
  defineProps<{
    /** seconds; null if there is none yet (or what was typed is no time, see display) */
    modelValue: number | null
    label: string
    step?: number
    min?: number
    max?: number
    /** where stepping starts without a value */
    start?: number
    format?: (value: number) => string
    /** shown instead of the formatted value */
    display?: string
    /** reads a typed time; without it a tap on the number emits "type" */
    parse?: (text: string) => number | null
    /** text of the error for an unreadable or refused input */
    parseError?: string
    /** shown in the empty text field, such as the accepted forms */
    placeholder?: string
    /** label beside the buttons (entry of a plan) instead of above them (editor) */
    inline?: boolean
    note?: string
    noteHighlighted?: boolean
    lessLabel?: string
    moreLabel?: string
    errors?: string[]
  }>(),
  {
    step: 30,
    min: 30,
    max: 3600,
    start: 300,
    format: (value: number) =>
      `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`,
    display: undefined,
    parse: undefined,
    parseError: undefined,
    placeholder: undefined,
    note: undefined,
    lessLabel: undefined,
    moreLabel: undefined,
    errors: () => [],
  },
)
const emit = defineEmits<{ 'update:modelValue': [value: number]; type: [] }>()

const typing = ref(false)
const text = computed(() => props.display ?? (props.modelValue === null ? '' : props.format(props.modelValue)))
const canLess = computed(() => props.modelValue === null || props.modelValue > props.min)
const canMore = computed(() => props.modelValue === null || props.modelValue < props.max)

/** As DurationStepper of the app: a shorter time from a file jumps to the minimum upwards; down is off. */
function move(by: number) {
  const base = props.modelValue ?? props.start
  const next = base < props.min && by > 0 ? props.min : Math.min(props.max, Math.max(props.min, base + by))
  emit('update:modelValue', next)
}
function tap() {
  if (props.parse) typing.value = true
  else emit('type')
}
function validate(input: string): string | null {
  return props.parse?.(input.trim()) === null ? (props.parseError ?? t('field_invalid')) : null
}
function typed(input: string) {
  const value = props.parse?.(input.trim())
  if (value !== null && value !== undefined) emit('update:modelValue', value)
}
</script>

<template>
  <div>
    <p v-if="!inline" class="pt-2 text-body-small text-mute">{{ label }}</p>
    <div
      class="flex items-center"
      :class="inline ? 'min-h-18 flex-wrap justify-end gap-2 py-2' : 'gap-3'"
      role="group"
      :aria-label="label"
    >
      <!-- With large type the buttons move below the label. -->
      <div v-if="inline" class="min-w-min flex-1">
        <p class="text-body">{{ label }}</p>
        <p v-if="note" class="text-meta" :class="noteHighlighted ? 'text-accent' : 'text-mute'">{{ note }}</p>
      </div>
      <div class="flex items-center" :class="inline ? 'gap-2' : 'min-w-0 flex-1 gap-3'">
        <StepButton symbol="−" :label="lessLabel ?? t('editor_less_time')" :disabled="!canLess" @click="move(-step)" />
        <button
          type="button"
          data-value
          class="min-h-14 rounded-md py-3 text-center text-counter"
          :class="inline ? 'min-w-18' : 'min-w-0 flex-1'"
          :aria-label="`${label}: ${text}`"
          @click="tap"
        >
          <span aria-live="polite">{{ text }}</span>
        </button>
        <StepButton symbol="+" :label="moreLabel ?? t('editor_more_time')" :disabled="!canMore" @click="move(step)" />
      </div>
    </div>
    <p v-if="!inline && note" class="text-meta" :class="noteHighlighted ? 'text-accent' : 'text-mute'">{{ note }}</p>
    <Notice v-for="error in errors" :key="error">{{ error }}</Notice>
    <TextSheet
      v-if="parse"
      :open="typing"
      :label="label"
      :value="text"
      :placeholder="placeholder"
      :validate="validate"
      @done="typed"
      @close="typing = false"
    />
  </div>
</template>
