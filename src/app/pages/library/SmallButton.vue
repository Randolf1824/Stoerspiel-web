<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// A small symbol without a border, in a target of full size (rows of the library and of a plan).
import Icon from '../../../ui/icons/Icon.vue'
import type { IconName } from '../../../ui/icons/icons'
import { vPress } from '../../../ui/press'

defineProps<{ icon: IconName; label: string; disabled?: boolean }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    v-press
    type="button"
    class="inline-flex size-12 shrink-0 items-center justify-center rounded-md text-mute"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    @click="emit('click')"
  >
    <Icon :name="icon" :size="20" />
  </button>
</template>
