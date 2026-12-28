<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'

defineProps<{ checked: boolean }>()
</script>

<template>
  <span
    aria-hidden="true"
    class="inline-flex size-6 shrink-0 items-center justify-center rounded-box transition-colors duration-150"
    :class="checked ? 'border-[1.5px] border-ink' : 'border border-rule'"
  >
    <Icon name="check" :size="18" class="transition-opacity duration-150" :class="!checked && 'opacity-0'" />
  </span>
</template>
