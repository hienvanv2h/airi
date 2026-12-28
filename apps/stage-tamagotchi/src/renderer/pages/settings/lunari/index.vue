<script setup lang="ts">
import type { LunariDiscreteGpu } from '../../../../shared/lunari/core'

import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { Button, FieldCheckbox } from '@proj-airi/ui'
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'

import { lunariCoreGetDiscreteGpu, lunariCoreGetInfo, lunariCoreOpenDataDir, lunariCoreSetDiscreteGpu } from '../../../../shared/lunari/core'
import { useLunariModuleEnabled } from '../../../lunari/shared/settings'

const { t } = useI18n()
const getInfo = useElectronEventaInvoke(lunariCoreGetInfo)
const openDataDir = useElectronEventaInvoke(lunariCoreOpenDataDir)
const getDiscreteGpu = useElectronEventaInvoke(lunariCoreGetDiscreteGpu)
const setDiscreteGpu = useElectronEventaInvoke(lunariCoreSetDiscreteGpu)

// Modules are listed one by one, not from a list: settings search reads only literal translation keys.
const desktopPetEnabled = useLunariModuleEnabled('desktop-pet')

const dataDir = shallowRef<string>()

/** The main process keeps this option: it needs it before any page opens. */
const gpu = shallowRef<LunariDiscreteGpu>()
const discreteGpu = computed({
  get: () => gpu.value?.enabled ?? true,
  set: async (enabled) => {
    try {
      gpu.value = await setDiscreteGpu({ enabled })
    }
    catch (error) {
      console.error('[lunari] failed to save the GPU option', error)
    }
  },
})

onMounted(async () => {
  try {
    dataDir.value = (await getInfo()).dataDir
    gpu.value = await getDiscreteGpu()
  }
  catch (error) {
    console.error('[lunari] failed to read lunari info', error)
  }
})

async function handleOpenDataDir() {
  try {
    await openDataDir()
  }
  catch {
    toast.error(t('lunari.settings.data.open-error'))
  }
}
</script>

<template>
  <div :class="['flex flex-col gap-6', 'font-normal']">
    <section :class="['flex flex-col gap-3']">
      <div>
        <h2 :class="['text-lg font-medium']">
          {{ t('lunari.settings.modules.title') }}
        </h2>
        <p :class="['text-sm text-neutral-500 dark:text-neutral-400']">
          {{ t('lunari.settings.modules.description') }}
        </p>
      </div>

      <div :class="['flex flex-col gap-3', 'rounded-xl p-4', 'bg-neutral-50 dark:bg-neutral-800/50']">
        <FieldCheckbox
          v-model="desktopPetEnabled"
          :label="t('lunari.desktop-pet.title')"
          :description="t('lunari.desktop-pet.description')"
        />
        <RouterLink
          to="/settings/lunari/desktop-pet"
          :class="[
            'flex items-center gap-1 self-start',
            'text-sm text-primary-600 dark:text-primary-400',
            'hover:underline',
          ]"
        >
          {{ t('lunari.settings.modules.configure') }}
          <div :class="['i-solar:alt-arrow-right-linear']" />
        </RouterLink>
      </div>
    </section>

    <section :class="['flex flex-col gap-3']">
      <h2 :class="['text-lg font-medium']">
        {{ t('lunari.settings.graphics.title') }}
      </h2>
      <div :inert="!gpu" :class="['flex flex-col gap-3', 'rounded-xl p-4', 'bg-neutral-50 dark:bg-neutral-800/50']">
        <FieldCheckbox
          v-model="discreteGpu"
          :label="t('lunari.settings.graphics.gpu.title')"
          :description="t('lunari.settings.graphics.gpu.description')"
        />
        <p v-if="gpu?.needsRestart" :class="['text-sm text-amber-600 dark:text-amber-400']">
          {{ t('lunari.settings.graphics.gpu.restart') }}
        </p>
      </div>
    </section>

    <section :class="['flex flex-col gap-3']">
      <div>
        <h2 :class="['text-lg font-medium']">
          {{ t('lunari.settings.data.title') }}
        </h2>
        <p :class="['text-sm text-neutral-500 dark:text-neutral-400']">
          {{ t('lunari.settings.data.description') }}
        </p>
      </div>
      <code
        v-if="dataDir"
        :class="['break-all rounded-lg px-3 py-2', 'text-xs', 'bg-neutral-100 dark:bg-neutral-800']"
      >{{ dataDir }}</code>
      <Button
        :class="['self-start']"
        icon="i-solar:folder-open-bold-duotone"
        :label="t('lunari.settings.data.open')"
        @click="handleOpenDataDir"
      />
    </section>

    <div
      v-motion
      :class="[
        'pointer-events-none text-neutral-200/50 dark:text-neutral-600/20',
        'fixed top-[calc(100dvh-12rem)] bottom-0 right--10 z--1',
        'size-60 flex items-center justify-center',
      ]"
      :initial="{ scale: 0.9, opacity: 0, rotate: 180 }"
      :enter="{ scale: 1, opacity: 1, rotate: 0 }"
      :duration="500"
    >
      <div v-motion :class="['text-60', 'i-solar:moon-stars-bold-duotone']" />
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: lunari.settings.title
  subtitleKey: settings.title
  descriptionKey: lunari.settings.description
  icon: i-solar:moon-stars-bold-duotone
  settingsEntry: true
  order: 10
  stageTransition:
    name: slide
    pageSpecificAvailable: true
</route>
