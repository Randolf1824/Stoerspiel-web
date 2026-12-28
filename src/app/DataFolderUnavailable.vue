<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The data folder cannot be used (SPEC 5.1, 11.2).
import { computed } from 'vue'
import { t } from '../i18n'
import Heading from '../ui/components/Heading.vue'
import Notice from '../ui/components/Notice.vue'
import OutlineButton from '../ui/components/OutlineButton.vue'
import PrimaryButton from '../ui/components/PrimaryButton.vue'
import { useApp } from './app'

const { dataFolder } = useApp()
const permission = computed(() => {
  const state = dataFolder.state.value
  return state.status === 'unavailable' && state.reason === 'permission'
})

async function act(step: () => Promise<void>) {
  await step()
  await useApp().refresh()
}
</script>

<template>
  <div class="mx-auto flex min-h-full w-full max-w-152 flex-col justify-center gap-4 p-6">
    <Heading :level="1" variant="title">
      {{ t(permission ? 'web_folder_access_title' : 'onboarding_unavailable_title') }}
    </Heading>
    <p class="text-body text-mute">
      {{ t(permission ? 'web_folder_access_text' : 'onboarding_unavailable_text') }}
    </p>
    <Notice v-if="dataFolder.choiceFailed.value">{{ t('onboarding_choice_failed') }}</Notice>
    <PrimaryButton v-if="permission" class="mt-4 w-full" @click="act(() => dataFolder.allow())">
      {{ t('web_folder_allow') }}
    </PrimaryButton>
    <PrimaryButton
      v-if="dataFolder.supported"
      :variant="permission ? 'secondary' : 'primary'"
      class="w-full"
      @click="act(() => dataFolder.choose())"
    >
      {{ t('onboarding_unavailable_button') }}
    </PrimaryButton>
    <OutlineButton class="w-full" @click="act(() => dataFolder.useBrowser())">
      {{ t('web_folder_use_browser') }}
    </OutlineButton>
  </div>
</template>
