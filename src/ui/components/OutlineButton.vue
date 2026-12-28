<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'

defineProps<{ icon?: IconName; disabled?: boolean }>()
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button
    v-press="{ scale: true }"
    type="button"
    :disabled="disabled"
    class="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-rule px-4 py-2
      text-button text-ink"
    @click="emit('click', $event)"
  >
    <Icon v-if="icon" :name="icon" :size="20" />
    <span><slot /></span>
  </button>
</template>
