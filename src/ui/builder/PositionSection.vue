<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The row "Position", which unfolds the buttons; they are for who cannot drag (SPEC 6.3).
import { ref } from 'vue'
import { t } from '../../i18n'
import { vPress } from '../press'

const open = ref(false)
</script>

<template>
  <button
    v-press="{ kind: 'row' }"
    type="button"
    :aria-expanded="open"
    :aria-label="t('position_title')"
    class="flex min-h-14 w-full items-center text-left"
    @click="open = !open"
  >
    <span class="flex-1 text-body">{{ t('position_title') }}</span>
    <span class="text-counter" aria-hidden="true">{{ open ? '−' : '+' }}</span>
  </button>
  <slot v-if="open" />
</template>
