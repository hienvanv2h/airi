<script setup lang="ts">
import type { PackSummary } from '../../../../../shared/lunari/desktop-pet-pack'
import type { LineLanguageSetting } from '../../../../lunari/desktop-pet/default-pack'

import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { DoubleCheckButton, FieldCheckbox, FieldRange, FieldSelect } from '@proj-airi/ui'
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ModelExport from '../../../../lunari/desktop-pet/ModelExport.vue'

import { DEFAULT_PACK_ID, desktopPetPacksList } from '../../../../../shared/lunari/desktop-pet-pack'
import { useDesktopPetSettings } from '../../../../lunari/desktop-pet/settings'
import { useLunariModuleEnabled } from '../../../../lunari/shared/settings'

const { t } = useI18n()
const enabled = useLunariModuleEnabled('desktop-pet')
const { gravity, throwStrength, swayStrength, scale, footSink, speechBubble, reactionVolume, activePack, lineLanguage, bubbleAiReplies, showZones, reset } = useDesktopPetSettings()

const listPacks = useElectronEventaInvoke(desktopPetPacksList)
const packs = shallowRef<PackSummary[]>([])
onMounted(async () => {
  packs.value = await listPacks().catch(() => [])
})

const packOptions = computed(() => {
  const options = [
    { label: t('lunari.desktop-pet.pack.built-in'), value: DEFAULT_PACK_ID },
    ...packs.value.map(pack => ({ label: `${pack.name} (${pack.language})`, value: pack.id })),
  ]
  // A pack that went away still shows, so the choice is never blank.
  if (!options.some(option => option.value === activePack.value))
    options.push({ label: t('lunari.desktop-pet.pack.missing', { id: activePack.value }), value: activePack.value })
  return options
})
/** A pack of the user's speaks its own language, so the language of the lines only sets the built-in pack. */
const usesBuiltInPack = computed(() => activePack.value === DEFAULT_PACK_ID)

// Each language is named in itself, so it reads right whatever the language of the app.
const lineLanguageOptions = computed<{ label: string, value: LineLanguageSetting }[]>(() => [
  { label: t('lunari.desktop-pet.line-language.app'), value: 'app' },
  { label: 'Tiếng Việt', value: 'vi' },
  { label: 'English', value: 'en' },
])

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
      <FieldRange
        v-model="swayStrength"
        as="div"
        :min="0"
        :max="2"
        :step="0.1"
        :default-value="1"
        :format-value="formatMultiplier"
        :label="t('lunari.desktop-pet.sway-strength.title')"
        :description="t('lunari.desktop-pet.sway-strength.description')"
      />
      <FieldCheckbox
        v-model="speechBubble"
        :label="t('lunari.desktop-pet.speech-bubble.title')"
        :description="t('lunari.desktop-pet.speech-bubble.description')"
      />
      <div :class="['flex flex-col gap-6', speechBubble ? '' : 'pointer-events-none opacity-50']">
        <FieldRange
          v-model="reactionVolume"
          as="div"
          :min="0"
          :max="1"
          :step="0.05"
          :default-value="0.8"
          :format-value="formatPercent"
          :label="t('lunari.desktop-pet.reaction-volume.title')"
          :description="t('lunari.desktop-pet.reaction-volume.description')"
        />
        <FieldSelect
          v-model="activePack"
          :label="t('lunari.desktop-pet.pack.title')"
          :description="t('lunari.desktop-pet.pack.description')"
          :options="packOptions"
        />
        <RouterLink
          to="/settings/lunari/desktop-pet/scenarios"
          :class="[
            'flex items-center gap-1 self-start',
            'text-sm text-primary-600 dark:text-primary-400',
            'hover:underline',
          ]"
        >
          {{ t('lunari.desktop-pet.scenarios.open') }}
          <div :class="['i-solar:alt-arrow-right-linear']" />
        </RouterLink>
        <FieldSelect
          v-model="lineLanguage"
          :disabled="!usesBuiltInPack"
          :label="t('lunari.desktop-pet.line-language.title')"
          :description="usesBuiltInPack ? t('lunari.desktop-pet.line-language.description') : t('lunari.desktop-pet.line-language.follows-pack')"
          :options="lineLanguageOptions"
        />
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

    <ModelExport />

    <div :class="['flex items-center justify-between gap-4', 'border-t border-neutral-200 pt-6 dark:border-neutral-800']">
      <div :class="['flex flex-col gap-1']">
        <span :class="['text-sm font-medium']">{{ t('lunari.desktop-pet.reset.title') }}</span>
        <span :class="['text-xs text-neutral-500 dark:text-neutral-400']">{{ t('lunari.desktop-pet.reset.description') }}</span>
      </div>
      <DoubleCheckButton color="orange" @confirm="reset()">
        {{ t('lunari.desktop-pet.reset.button') }}
        <template #confirm>
          {{ t('lunari.desktop-pet.reset.confirm') }}
        </template>
        <template #cancel>
          {{ t('lunari.desktop-pet.reset.cancel') }}
        </template>
      </DoubleCheckButton>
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
