<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
withDefaults(defineProps<{ as?: string }>(), { as: 'p' })
</script>

<template>
  <component :is="as" class="text-label text-mute"><slot /></component>
</template>
