<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Gives a page its context (usePage, useNavigation, useUnsavedGuard).
import { provide, type Component } from 'vue'
import { PAGE } from './navigation/page'
import type { MainTab } from './navigation/tabs'

const props = defineProps<{ component: Component; params?: object; pageKey: number | null; tab?: MainTab }>()
provide(PAGE, { key: props.pageKey, tab: props.tab })
</script>

<template>
  <component :is="component" v-bind="params" />
</template>
