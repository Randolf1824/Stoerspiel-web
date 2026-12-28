<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import type { IconName } from '../icons/icons'
import { vPress } from '../press'
import CheckBoxMark from './CheckBoxMark.vue'

defineProps<{ label: string; selected: boolean; multiple?: boolean; icon?: IconName }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    v-press="{ kind: 'row' }"
    type="button"
    :role="multiple ? 'checkbox' : 'radio'"
    :aria-checked="selected"
    class="flex min-h-14 w-full items-center gap-3 border-t border-rule py-2 text-left"
    @click="emit('click')"
  >
    <Icon v-if="icon" :name="icon" />
    <span class="min-w-0 flex-1 text-body">{{ label }}</span>
    <CheckBoxMark v-if="multiple" :checked="selected" />
    <Icon v-else-if="selected" name="check" :size="22" />
  </button>
</template>
