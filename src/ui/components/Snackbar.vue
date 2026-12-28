<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'

defineProps<{ text: string; actionLabel?: string; error?: boolean }>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <div
    class="flex min-h-13 w-full max-w-140 flex-wrap items-center justify-end gap-x-3 rounded-md bg-button-bg px-4 py-1
      text-button-fg"
  >
    <Icon v-if="error" name="warning" :size="20" />
    <span class="min-w-40 flex-1 py-2 text-body-small">{{ text }}</span>
    <button
      v-if="actionLabel"
      v-press
      type="button"
      class="min-h-12 rounded-md px-2 text-button underline"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </button>
  </div>
</template>
