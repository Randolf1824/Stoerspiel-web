<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
defineProps<{ checked: boolean }>()
</script>

<template>
  <!-- Only the picture: the row around it is the control (SwitchRow). -->
  <span
    aria-hidden="true"
    class="relative inline-block h-8 w-13 shrink-0 rounded-md border-[1.5px] transition-colors duration-150
      ease-standard"
    :class="checked ? 'border-button-bg bg-button-bg' : 'border-mute'"
  >
    <span
      class="absolute top-1/2 left-[2.5px] size-6 -translate-y-1/2 rounded-thumb transition-[translate,background-color]
        duration-150 ease-standard"
      :class="checked ? 'translate-x-5 bg-button-fg' : 'translate-x-0 bg-mute'"
    />
  </span>
</template>
