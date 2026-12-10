<script setup lang="ts">
import { FieldCheckbox } from '@proj-airi/ui'
import { useI18n } from 'vue-i18n'

import { useLunariModuleEnabled } from '../../../lunari/shared/settings'

const { t } = useI18n()
const enabled = useLunariModuleEnabled('desktop-pet')
</script>

<template>
  <div :class="['flex flex-col gap-6', 'font-normal']">
    <FieldCheckbox
      v-model="enabled"
      :label="t('lunari.desktop-pet.title')"
      :description="t('lunari.desktop-pet.description')"
    />
    <p :class="['text-sm text-neutral-500 dark:text-neutral-400']">
      {{ t('lunari.desktop-pet.coming-soon') }}
    </p>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: lunari.desktop-pet.title
  subtitleKey: lunari.settings.title
  stageTransition:
    name: slide
</route>
