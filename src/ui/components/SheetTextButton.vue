<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { vPress } from '../press'

const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    v-press
    type="button"
    class="mt-1 flex min-h-12 w-full items-center justify-center rounded-md text-body-small text-mute underline"
    @click="emit('click')"
  >
    <slot />
  </button>
</template>
