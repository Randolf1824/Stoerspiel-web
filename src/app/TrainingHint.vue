<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// Before the first training: a locked phone or a closed tab may stop it (SPEC 11.3).
import { t } from '../i18n'
import AppSheet from '../ui/components/AppSheet.vue'
import PrimaryButton from '../ui/components/PrimaryButton.vue'
import SheetHeader from '../ui/components/SheetHeader.vue'
import { useApp } from './app'

const { training } = useApp()
</script>

<template>
  <AppSheet
    :open="training.hintOpen.value"
    :label="t('web_hint_training_title')"
    @close="training.dismissHint()"
  >
    <SheetHeader :title="t('web_hint_training_title')" />
    <p class="text-body-small text-mute">{{ t('web_hint_training_text') }}</p>
    <!-- Directly from the click, so that the sounds are allowed. -->
    <PrimaryButton class="mt-6 w-full" haptics="confirm" @click="training.continueStart()">
      {{ t('background_later') }}
    </PrimaryButton>
  </AppSheet>
</template>
