<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'

defineProps<{ actionText?: string }>()
const emit = defineEmits<{ action: [] }>()
</script>

<template>
  <!-- Hinweiszeile: stays until the state is put right. -->
  <div class="flex gap-2.5 rounded-md border border-rule px-3.5 py-3">
    <Icon name="warning" />
    <div class="min-w-0 flex-1">
      <p class="text-body-small"><slot /></p>
      <button
        v-if="actionText"
        v-press
        type="button"
        class="mt-1 min-h-12 rounded-md text-button underline"
        @click="emit('action')"
      >
        {{ actionText }}
      </button>
    </div>
  </div>
</template>
