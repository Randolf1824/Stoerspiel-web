<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import Icon from '../icons/Icon.vue'
</script>

<template>
  <!-- A hint or an error: icon and ink text, never colour alone. -->
  <p class="flex gap-2 py-1 text-body-small text-ink">
    <Icon name="warning" />
    <span class="min-w-0"><slot /></span>
  </p>
</template>
