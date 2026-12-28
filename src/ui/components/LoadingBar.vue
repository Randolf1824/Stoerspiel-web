<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
defineProps<{ text: string }>()
</script>

<template>
  <div class="w-full py-3" aria-live="polite">
    <p class="mb-3 text-body-small">{{ text }}</p>
    <div aria-hidden="true" class="h-[3px] overflow-hidden rounded-full bg-rule">
      <div class="bar h-full w-[35%] rounded-full bg-ink" />
    </div>
  </div>
</template>

<style scoped>
/* With "remove animations" it stands still. */
@media (prefers-reduced-motion: no-preference) {
  .bar {
    animation: slide 1.4s linear infinite;
  }
}

@keyframes slide {
  from {
    translate: -100% 0;
  }
  to {
    translate: 290% 0;
  }
}
</style>
