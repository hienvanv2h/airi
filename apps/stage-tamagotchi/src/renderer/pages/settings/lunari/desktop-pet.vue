<script setup lang="ts">
import { FieldCheckbox, FieldRange } from '@proj-airi/ui'
import { useI18n } from 'vue-i18n'

import { useDesktopPetSettings } from '../../../lunari/desktop-pet/settings'
import { useLunariModuleEnabled } from '../../../lunari/shared/settings'

const { t } = useI18n()
const enabled = useLunariModuleEnabled('desktop-pet')
const { gravity, throwStrength, scale, footSink, speechBubble, bubbleAiReplies, showZones } = useDesktopPetSettings()

function formatPercent(value: number) {
  return `${Math.round(value * 100)} %`
}

function formatCentimeters(value: number) {
  return `${value.toFixed(1)} cm`
}

function formatMultiplier(value: number) {
  return `×${value.toFixed(1)}`
}
</script>

<template>
  <div :class="['flex flex-col gap-6', 'font-normal']">
    <FieldCheckbox
      v-model="enabled"
      :label="t('lunari.desktop-pet.title')"
      :description="t('lunari.desktop-pet.description')"
    />
    <p :class="['text-sm text-neutral-500 dark:text-neutral-400']">
      {{ t('lunari.desktop-pet.hint') }}
    </p>

    <div :class="['flex flex-col gap-6', enabled ? '' : 'pointer-events-none opacity-50']">
      <FieldRange
        v-model="scale"
        as="div"
        :min="0.5"
        :max="2"
        :step="0.05"
        :default-value="1"
        :format-value="formatPercent"
        :label="t('lunari.desktop-pet.scale.title')"
        :description="t('lunari.desktop-pet.scale.description')"
      />
      <FieldRange
        v-model="footSink"
        as="div"
        :min="0"
        :max="8"
        :step="0.5"
        :default-value="4.5"
        :format-value="formatCentimeters"
        :label="t('lunari.desktop-pet.foot-sink.title')"
        :description="t('lunari.desktop-pet.foot-sink.description')"
      />
      <FieldCheckbox
        v-model="gravity"
        :label="t('lunari.desktop-pet.gravity.title')"
        :description="t('lunari.desktop-pet.gravity.description')"
      />
      <FieldRange
        v-model="throwStrength"
        as="div"
        :min="0"
        :max="2"
        :step="0.1"
        :default-value="1"
        :format-value="formatMultiplier"
        :label="t('lunari.desktop-pet.throw-strength.title')"
        :description="t('lunari.desktop-pet.throw-strength.description')"
      />
      <FieldCheckbox
        v-model="speechBubble"
        :label="t('lunari.desktop-pet.speech-bubble.title')"
        :description="t('lunari.desktop-pet.speech-bubble.description')"
      />
      <div :class="[speechBubble ? '' : 'pointer-events-none opacity-50']">
        <FieldCheckbox
          v-model="bubbleAiReplies"
          :label="t('lunari.desktop-pet.bubble-ai-replies.title')"
          :description="t('lunari.desktop-pet.bubble-ai-replies.description')"
        />
      </div>
      <FieldCheckbox
        v-model="showZones"
        :label="t('lunari.desktop-pet.show-zones.title')"
        :description="t('lunari.desktop-pet.show-zones.description')"
      />
    </div>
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
