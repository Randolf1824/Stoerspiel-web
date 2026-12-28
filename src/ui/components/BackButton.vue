<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { t } from '../../i18n'
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'

defineProps<{ text?: string }>()
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    v-press
    type="button"
    class="inline-flex min-h-14 shrink-0 items-center gap-1 rounded-md px-3 text-section"
    @click="emit('click')"
  >
    <Icon name="chevron" :size="28" class="rotate-180" />
    <span>{{ text ?? t('editor_back') }}</span>
  </button>
</template>
