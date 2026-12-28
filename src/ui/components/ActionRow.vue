<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'

defineProps<{ label: string }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    v-press="{ kind: 'row' }"
    type="button"
    class="flex min-h-16 w-full items-center gap-3 border-b border-rule py-2 text-left"
    @click="emit('click')"
  >
    <span class="min-w-0 flex-1 text-body">{{ label }}</span>
    <Icon name="chevron" class="text-mute" />
  </button>
</template>
