<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
// The list of what is shipped, and behind each entry the text of its licence (SPEC 6.10).
import { ref, shallowRef, watch } from 'vue'
import { t } from '../../../i18n'
import AppSheet from '../../../ui/components/AppSheet.vue'
import ListRow from '../../../ui/components/ListRow.vue'
import PrimaryButton from '../../../ui/components/PrimaryButton.vue'
import SheetHeader from '../../../ui/components/SheetHeader.vue'
import { LICENCES, type Licence } from './licences'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

// Shallow: the loaded text is only taken for the very entry that is still chosen.
const chosen = shallowRef<Licence | null>(null)
const text = ref('')
watch(() => props.open, (open) => open && (chosen.value = null))

async function show(licence: Licence) {
  text.value = ''
  chosen.value = licence
  const loaded = await licence.text()
  if (chosen.value === licence) text.value = loaded
}
</script>

<template>
  <AppSheet :open="open" :label="t('settings_licences')" @close="emit('close')">
    <template v-if="chosen === null">
      <SheetHeader :title="t('settings_licences')" />
      <ListRow
        v-for="entry in LICENCES"
        :key="entry.name"
        :title="entry.name"
        :meta="entry.licence"
        @click="show(entry)"
      />
    </template>
    <template v-else>
      <SheetHeader :title="chosen.name" :meta="chosen.licence" />
      <p class="text-body-small wrap-break-word whitespace-pre-wrap">{{ text }}</p>
      <PrimaryButton class="mt-4 w-full" @click="chosen = null">{{ t('run_done') }}</PrimaryButton>
    </template>
  </AppSheet>
</template>
