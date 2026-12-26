<script setup lang="ts">
/**
 * Saves the VRM of the character in use to a file, as it was imported. What its author allows shows first, as a file
 * out of the app is easily passed on.
 */
import type { VrmLicense } from './vrm-license'

import { errorMessageFrom } from '@moeru/std'
import { useDownload } from '@proj-airi/stage-ui/composables/download'
import { DisplayModelFormat, useDisplayModelsStore } from '@proj-airi/stage-ui/stores/display-models'
import { useSettingsStageModel } from '@proj-airi/stage-ui/stores/settings/stage-model'
import { Button } from '@proj-airi/ui'
import { storeToRefs } from 'pinia'
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'

import { readVrmLicense, vrmFileName } from './vrm-license'

const { t } = useI18n()
const displayModels = useDisplayModelsStore()
const { stageModelSelected } = storeToRefs(useSettingsStageModel())

const model = shallowRef<{ name: string, file: Blob, license?: VrmLicense }>()
const loading = shallowRef(false)
/** Each read counts, so a slow one never replaces a later one. */
let reads = 0

watch(stageModelSelected, async (id) => {
  const read = ++reads
  model.value = undefined
  loading.value = true
  try {
    const found = id ? await displayModels.getDisplayModel(id) : undefined
    if (found?.format !== DisplayModelFormat.VRM)
      return
    const file = found.type === 'file' ? found.file : await fetch(found.url).then(response => response.blob())
    const license = await readVrmLicense(file)
    if (read === reads)
      model.value = { name: found.name, file, license }
  }
  catch (error) {
    console.error('[lunari:desktop-pet] could not read the model to export', error)
  }
  finally {
    if (read === reads)
      loading.value = false
  }
}, { immediate: true })

const size = computed(() => model.value ? `${(model.value.file.size / 1024 / 1024).toFixed(1)} MB` : '')

const rows = computed(() => {
  const license = model.value?.license
  if (!license)
    return []
  const open = t('lunari.desktop-pet.export.not-stated')
  const no = t('lunari.desktop-pet.export.no')
  const yes = t('lunari.desktop-pet.export.yes')
  const modification = { no, yes, private: t('lunari.desktop-pet.export.modification-private') }
  const commercial = { no, yes, personal: t('lunari.desktop-pet.export.commercial-personal') }
  const credit = { no: t('lunari.desktop-pet.export.credit-no'), yes: t('lunari.desktop-pet.export.credit-yes') }
  return [
    { label: t('lunari.desktop-pet.export.author'), value: license.authors.join(', ') || open },
    ...(license.copyright ? [{ label: t('lunari.desktop-pet.export.copyright'), value: license.copyright }] : []),
    { label: t('lunari.desktop-pet.export.modification'), value: license.modification ? modification[license.modification] : open },
    { label: t('lunari.desktop-pet.export.redistribution'), value: license.redistribution ? { no, yes }[license.redistribution] : open },
    { label: t('lunari.desktop-pet.export.commercial'), value: license.commercial ? commercial[license.commercial] : open },
    { label: t('lunari.desktop-pet.export.credit'), value: license.credit ? credit[license.credit] : open },
    ...(license.thirdParty ? [{ label: t('lunari.desktop-pet.export.third-party'), value: license.thirdParty }] : []),
  ]
})

function save() {
  if (!model.value)
    return
  try {
    useDownload(model.value.file, vrmFileName(model.value.name)).download()
  }
  catch (error) {
    toast.error(t('lunari.desktop-pet.export.failed', { error: errorMessageFrom(error) ?? String(error) }))
  }
}
</script>

<template>
  <div :class="['flex flex-col gap-3', 'border-t border-neutral-200 pt-6 dark:border-neutral-800']">
    <div :class="['flex items-center justify-between gap-4']">
      <div :class="['min-w-0 flex flex-col gap-1']">
        <span :class="['text-sm font-medium']">{{ t('lunari.desktop-pet.export.title') }}</span>
        <span :class="['text-xs text-neutral-500 dark:text-neutral-400']">{{ t('lunari.desktop-pet.export.description') }}</span>
      </div>
      <Button
        :class="['shrink-0']"
        icon="i-solar:export-linear"
        :label="t('lunari.desktop-pet.export.button')"
        :disabled="!model"
        :loading="loading"
        @click="save"
      />
    </div>
    <div v-if="model" :class="['flex flex-col gap-2', 'rounded-xl p-4', 'bg-neutral-50 dark:bg-neutral-800/50', 'text-xs']">
      <span :class="['break-all text-sm font-medium']">{{ model.name }} · {{ size }}</span>
      <template v-if="model.license">
        <dl :class="['grid grid-cols-[auto_1fr] gap-x-4 gap-y-1', 'm-0']">
          <template v-for="row in rows" :key="row.label">
            <dt :class="['text-neutral-500 dark:text-neutral-400']">
              {{ row.label }}
            </dt>
            <dd :class="['m-0 min-w-0 break-words']">
              {{ row.value }}
            </dd>
          </template>
        </dl>
        <a
          v-if="model.license.url"
          :href="model.license.url"
          target="_blank"
          rel="noopener noreferrer"
          :class="['self-start break-all', 'text-primary-600 dark:text-primary-400', 'hover:underline']"
        >
          {{ model.license.name ?? t('lunari.desktop-pet.export.terms') }}
        </a>
        <span v-else-if="model.license.name">{{ model.license.name }}</span>
      </template>
      <span v-else>{{ t('lunari.desktop-pet.export.no-license') }}</span>
    </div>
    <span v-else-if="!loading" :class="['text-xs text-neutral-500 dark:text-neutral-400']">
      {{ t('lunari.desktop-pet.export.not-vrm') }}
    </span>
  </div>
</template>
