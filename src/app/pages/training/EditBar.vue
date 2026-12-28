<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The bar with the main action while partner and note are changed. Messages stay above it.
import BottomBar from '../../../ui/components/BottomBar.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import { useBottomBar } from '../../navigation/page'

defineProps<{ label: string; disabled: boolean }>()
const emit = defineEmits<{ click: [] }>()
useBottomBar()
</script>

<template>
  <BottomBar>
    <PrimaryButton class="w-full" haptics="confirm" :disabled="disabled" @click="emit('click')">
      {{ label }}
    </PrimaryButton>
  </BottomBar>
</template>
