<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The upright table of the plan preview on the desktop (SPEC 11.5). It takes the height it is given; where that is
// not enough for all of it, only the total and the numbers of exercises and breaks stay.
import { t, tn } from '../../../i18n'
import TableSurface from '../../../ui/components/TableSurface.vue'
import type { PreviewModel } from './preview'

defineProps<{ model: PreviewModel }>()
</script>

<template>
  <div class="[container-type:size]">
    <TableSurface class="h-full" tall>
      <p class="text-display font-normal [@container(min-height:40rem)]:text-[length:min(var(--text-timer),22cqw)]
        [@container(min-height:40rem)]:leading-none">{{ model.total }}</p>
      <p class="text-label text-table-mute">{{ t('plan_total') }}</p>
      <dl
        class="mt-2 hidden w-full flex-col [@container(min-height:32rem)]:mt-4 [@container(min-height:32rem)]:gap-1
          text-body-small [@container(min-height:25rem)]:flex [@container(min-height:40rem)]:mt-8 [@container(min-height:40rem)]:gap-3
          [@container(min-height:40rem)]:text-body"
      >
        <div class="flex justify-between gap-3">
          <dt class="text-table-mute">{{ t('preview_practice') }}</dt>
          <dd>{{ model.parts.practice }}</dd>
        </div>
        <div v-if="model.pauses > 0" class="flex justify-between gap-3">
          <dt class="text-table-mute">{{ model.pauses }} {{ tn('break_word', model.pauses) }}</dt>
          <dd>{{ model.parts.pauses }}</dd>
        </div>
        <div v-if="model.parts.countdown" class="flex justify-between gap-3">
          <dt class="text-table-mute">{{ t('preview_countdown_total') }}</dt>
          <dd>{{ model.parts.countdown }}</dd>
        </div>
      </dl>
      <template #second>
        <p class="flex items-baseline gap-1">
          <span class="text-index">{{ model.rows.length }}</span>
          <span class="text-body-small">{{ tn('exercise_word', model.rows.length) }}</span>
        </p>
        <p v-if="model.pauses > 0" class="flex items-baseline gap-1 [@container(min-height:25rem)]:hidden">
          <span class="text-index">{{ model.pauses }}</span>
          <span class="text-body-small">{{ tn('break_word', model.pauses) }}</span>
        </p>
        <ul
          class="mt-2 hidden w-full flex-col gap-1 [@container(min-height:32rem)]:mt-4
            [@container(min-height:32rem)]:gap-3 text-left [@container(min-height:25rem)]:flex [@container(min-height:40rem)]:mt-8
            [@container(min-height:40rem)]:gap-5"
        >
          <li v-for="part in model.categories" :key="part.category">
            <p class="flex items-baseline justify-between gap-3 text-body-small [@container(min-height:40rem)]:text-body">
              <span class="min-w-0 wrap-anywhere">{{ t(`category_${part.category}`) }}</span>
              <span>{{ part.duration }}</span>
            </p>
            <div
              aria-hidden="true"
              class="h-0.5 bg-table-line/20 [@container(min-height:32rem)]:mt-1 [@container(min-height:32rem)]:h-1
                [@container(min-height:40rem)]:mt-2 [@container(min-height:40rem)]:h-1.5"
            >
              <div class="h-full bg-table-line" :style="{ width: `${part.share * 100}%` }" />
            </div>
          </li>
        </ul>
      </template>
    </TableSurface>
  </div>
</template>
