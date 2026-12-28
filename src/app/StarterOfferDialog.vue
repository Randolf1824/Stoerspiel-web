<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// "Add example exercises?" (SPEC 6.9).
import { t } from '../i18n'
import AppDialog from '../ui/components/AppDialog.vue'
import { useApp } from './app'

const { starter } = useApp()
</script>

<template>
  <AppDialog
    :open="starter.state.value !== null"
    :title="t('starter_title')"
    :confirm-text="t(starter.state.value?.failed ? 'starter_retry' : 'starter_insert')"
    :cancel-text="t('starter_skip')"
    :confirm-disabled="starter.state.value?.busy"
    @confirm="starter.insert()"
    @cancel="starter.skip()"
  >
    <p>{{ t('starter_text') }}</p>
    <p v-if="starter.state.value?.failed" class="mt-2 text-ink">{{ t('starter_failed') }}</p>
  </AppDialog>
</template>
