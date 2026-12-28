<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script lang="ts">
export const MAIN_TABS = ['today', 'library', 'log', 'settings'] as const
export type MainTab = (typeof MAIN_TABS)[number]
</script>

<script setup lang="ts">
// Navigation: a bar below in a narrow window, a rail at the left in a wide one (SPEC 6.11).
import { computed } from 'vue'
import { t } from '../../i18n'
import Icon from '../icons/Icon.vue'
import { vPress } from '../press'

const props = defineProps<{ modelValue: MainTab }>()
const emit = defineEmits<{ 'update:modelValue': [tab: MainTab] }>()

const index = computed(() => MAIN_TABS.indexOf(props.modelValue))
</script>

<template>
  <nav
    class="order-last shrink-0 border-t border-rule bg-bg pb-[env(safe-area-inset-bottom)] wide:order-first
      wide:w-24 wide:overflow-y-auto wide:border-t-0 wide:border-r wide:pb-0 desk:w-60 desk:px-3"
  >
    <p class="hidden px-3 pt-7 pb-6 text-card-title desk:block">{{ t('app_name') }}</p>
    <div class="relative flex wide:flex-col desk:gap-1">
      <button
        v-for="tab in MAIN_TABS"
        :key="tab"
        v-press="{ kind: 'inset' }"
        type="button"
        :aria-current="tab === modelValue ? 'page' : undefined"
        class="flex min-h-20 min-w-0 flex-1 basis-0 flex-col items-center pt-[15px] pb-[15px] transition-colors
          duration-150 wide:flex-none desk:min-h-12 desk:flex-row desk:gap-3 desk:rounded-md desk:px-3 desk:py-2
          desk:hover:bg-ink/5"
        :class="tab === modelValue ? 'text-ink desk:bg-ink/8' : 'text-mute'"
        @click="emit('update:modelValue', tab)"
      >
        <Icon :name="tab" :size="22" />
        <!-- With large type all labels stop growing together before the longest one would be cut off. -->
        <span
          class="mt-[5px] max-w-full text-[length:min(var(--text-nav),3.4vw)] leading-tight whitespace-nowrap
            wide:text-[length:min(var(--text-nav),14px)] desk:mt-0 desk:text-body"
          :class="tab === modelValue ? 'font-semibold' : 'font-medium'"
        >
          {{ t(`nav_${tab}`) }}
        </span>
        <span
          aria-hidden="true"
          class="mt-[5px] h-[3px] w-4 desk:hidden"
          :class="tab === modelValue && 'wide:bg-accent'"
        />
      </button>
      <!-- In the bar one marker slides to the tapped tab while the pages slide. -->
      <span
        aria-hidden="true"
        data-marker
        class="pointer-events-none absolute bottom-[15px] left-0 flex w-1/4 justify-center transition-[translate]
          duration-250 ease-page wide:hidden"
        :style="{ translate: `${index * 100}% 0` }"
      >
        <span class="h-[3px] w-4 bg-accent" />
      </span>
    </div>
  </nav>
</template>
