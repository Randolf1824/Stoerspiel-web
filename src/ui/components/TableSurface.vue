<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 'horizontal': net across, parts above each other (plan card); 'vertical': parts side by side (figures) */
    net?: 'horizontal' | 'vertical'
    /** with a horizontal net: fills the given height, the net in the middle */
    tall?: boolean
  }>(),
  { net: 'horizontal' },
)
</script>

<template>
  <!-- Tisch: square plate, 2 px edge line 6 px inside, net with posts reaching over the plate. -->
  <div class="rounded-table bg-table p-1.5 text-table-line">
    <div
      v-if="net === 'horizontal'"
      class="border-2 border-table-line p-4.5"
      :class="tall && 'flex h-full flex-col'"
    >
      <div :class="tall ? 'flex min-h-0 flex-1 basis-0 flex-col items-center justify-center text-center' : 'contents'">
        <slot />
      </div>
      <div aria-hidden="true" class="relative -mx-[34px] my-4.5 h-[5px] shrink-0 border-y border-net-edge bg-net">
        <span class="absolute top-1/2 left-0 size-2.5 -translate-1/2 rounded-round bg-net-edge" />
        <span class="absolute top-1/2 right-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-round bg-net-edge" />
      </div>
      <div :class="tall ? 'flex min-h-0 flex-1 basis-0 flex-col items-center justify-center text-center' : 'contents'">
        <slot name="second" />
      </div>
    </div>
    <div v-else class="relative grid grid-cols-2 items-center border-2 border-table-line">
      <div class="min-w-0 px-4 py-3"><slot /></div>
      <div class="min-w-0 pr-4 pl-6"><slot name="second" /></div>
      <div
        aria-hidden="true"
        class="absolute -inset-y-3.5 left-1/2 w-[5px] -translate-x-1/2 border-x border-net-edge bg-net"
      >
        <span class="absolute top-0 left-1/2 size-2.5 -translate-1/2 rounded-round bg-net-edge" />
        <span class="absolute bottom-0 left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-round bg-net-edge" />
      </div>
    </div>
  </div>
</template>
