<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'
import Notice from './Notice.vue'

withDefaults(
  defineProps<{
    label: string
    value: string
    /** false for a row that only shows its value */
    clickable?: boolean
    actionText?: string
    errors?: string[]
  }>(),
  { clickable: true, actionText: undefined, errors: () => [] },
)
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <div class="border-b border-rule">
    <component
      :is="clickable ? 'button' : 'div'"
      v-press="clickable ? { kind: 'row' } : undefined"
      :type="clickable ? 'button' : undefined"
      class="flex min-h-16 w-full items-center gap-3 py-2 text-left"
      @click="clickable && emit('click')"
    >
      <span class="min-w-0 flex-1">
        <span class="block text-body-small text-mute">{{ label }}</span>
        <span class="block truncate text-body">{{ value }}</span>
      </span>
      <span v-if="actionText" class="text-body">{{ actionText }}</span>
      <Icon v-if="clickable" name="chevron" class="text-mute" />
    </component>
    <Notice v-for="error in errors" :key="error">{{ error }}</Notice>
  </div>
</template>
