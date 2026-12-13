<script setup lang="ts">
/**
 * Picks a body motion in the scenario editor: none, a `.vrma` file of the pack, or a clip of the model on stage. A
 * button beside it adds a new file; the default slot holds extras of the caller, such as a preview.
 */
import { Button, Select } from '@proj-airi/ui'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { isPackMotionFile } from '../../../shared/lunari/desktop-pet-pack'
import { motionName } from './motion-file'

const props = defineProps<{
  modelValue: string | undefined
  /** The `.vrma` files of the pack. */
  files: string[]
  /** The files of the pack nothing uses, marked as such. */
  unused?: string[]
  /** The clips of the model on stage; undefined while unknown. */
  clips?: string[]
  /** The label of the choice of no motion, which means something else to each caller. */
  noneLabel: string
  readOnly?: boolean
  /** A file is being added; the button spins. */
  adding?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [motion: string | undefined]
  'add': []
}>()

const { t } = useI18n()

/** Reka UI takes no empty value, so "no motion" has a name of its own. */
const NONE = '__none__'

const options = computed(() => {
  const current = props.modelValue
  const files = current && isPackMotionFile(current) && !props.files.includes(current) ? [...props.files, current] : props.files
  const known = props.clips ?? []
  // A clip the model lacks stays on the list, so the choice never goes blank.
  const clips = current && !isPackMotionFile(current) && !known.includes(current) ? [...known, current] : known
  return [
    { groupLabel: '', children: [{ label: props.noneLabel, value: NONE }] },
    ...(files.length ? [{ groupLabel: t('lunari.desktop-pet.scenarios.motion.pack'), children: files.map(file => ({ label: props.unused?.includes(file) ? `${motionName(file)} · ${t('lunari.desktop-pet.scenarios.motion.unused')}` : motionName(file), value: file })) }] : []),
    ...(clips.length ? [{ groupLabel: t('lunari.desktop-pet.scenarios.motion.model'), children: clips.map(clip => ({ label: clip, value: clip })) }] : []),
  ]
})

/** A clip of the model that the model on stage does not have. */
const missing = computed(() => {
  const current = props.modelValue
  return !!current && !isPackMotionFile(current) && !!props.clips && !props.clips.includes(current)
})

function choose(value: string) {
  emit('update:modelValue', value === NONE ? undefined : value)
}
</script>

<template>
  <div :class="['flex flex-col gap-1']">
    <div :class="['flex flex-wrap items-center gap-2']">
      <slot name="label" />
      <div :class="['w-48 shrink-0']">
        <Select
          size="sm"
          :model-value="props.modelValue ?? NONE"
          :options="options"
          :disabled="props.readOnly"
          @update:model-value="value => choose(String(value))"
        />
      </div>
      <Button
        v-if="!props.readOnly"
        size="sm"
        icon="i-solar:upload-minimalistic-linear"
        :label="t('lunari.desktop-pet.scenarios.motion.add')"
        :loading="props.adding"
        :disabled="props.adding"
        @click="emit('add')"
      />
      <slot />
    </div>
    <span v-if="missing" :class="['text-xs text-amber-600 dark:text-amber-400']">
      {{ t('lunari.desktop-pet.scenarios.motion.not-in-model') }}
    </span>
  </div>
</template>
