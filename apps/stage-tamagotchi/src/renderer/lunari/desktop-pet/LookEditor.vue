<script setup lang="ts">
/**
 * Edits the look of one situation in the scenario editor: for each moment it can have, a face of the model and the
 * extras of the moment. Every change hands back a whole new look.
 */
import type { PackFace, PackLook } from '../../../shared/lunari/desktop-pet-pack'
import type { LookMoment } from './pack-editor'

import { Checkbox, Input } from '@proj-airi/ui'
import { useI18n } from 'vue-i18n'

import FaceEditor from './FaceEditor.vue'

import { DEFAULT_STARTLE_MS } from './pack-editor'

const props = defineProps<{
  modelValue: PackLook
  moments: readonly LookMoment[]
  /** The faces of the model on stage; undefined while unknown. */
  faces?: Record<string, string[]>
  readOnly?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [look: PackLook]
}>()

const { t } = useI18n()

/** Sets the face of a moment, keeping the extras of the moment, or takes the moment away. */
function setFace(moment: LookMoment, face: PackFace | undefined) {
  const next: PackLook = { ...props.modelValue }
  if (!face)
    delete next[moment]
  else if (moment === 'startle')
    next.startle = { ...face, ms: props.modelValue.startle?.ms ?? DEFAULT_STARTLE_MS }
  else if (moment === 'after')
    next.after = { ...face, ...(props.modelValue.after?.motion ? { motion: true } : {}) }
  else
    next.held = face
  emit('update:modelValue', next)
}

function setStartleMs(value: number | undefined) {
  const startle = props.modelValue.startle
  if (startle)
    emit('update:modelValue', { ...props.modelValue, startle: { ...startle, ms: value ?? DEFAULT_STARTLE_MS } })
}

function setMotion(value: boolean) {
  const after = props.modelValue.after
  if (after)
    emit('update:modelValue', { ...props.modelValue, after: { ...after, motion: value } })
}
</script>

<template>
  <div :class="['flex flex-col gap-3']">
    <FaceEditor
      v-for="moment in props.moments"
      :key="moment"
      :model-value="props.modelValue[moment]"
      :faces="props.faces"
      :none-label="t('lunari.desktop-pet.scenarios.look.none')"
      :read-only="props.readOnly"
      @update:model-value="face => setFace(moment, face)"
    >
      <template #label>
        <span :class="['w-36 shrink-0', 'text-sm']">{{ t(`lunari.desktop-pet.scenarios.look.${moment}`) }}</span>
      </template>
      <label
        v-if="moment === 'startle' && props.modelValue.startle"
        :class="['flex items-center gap-1.5', 'text-xs text-neutral-500 dark:text-neutral-400']"
      >
        <div :class="['w-20']">
          <Input
            type="number"
            size="sm"
            :model-value="props.modelValue.startle.ms"
            :disabled="props.readOnly"
            @update:model-value="value => setStartleMs(value)"
          />
        </div>
        ms
      </label>
      <label
        v-if="moment === 'after' && props.modelValue.after"
        :class="['flex items-center gap-2', 'text-xs text-neutral-500 dark:text-neutral-400']"
      >
        <Checkbox
          :model-value="props.modelValue.after.motion ?? false"
          :disabled="props.readOnly"
          @update:model-value="value => setMotion(value)"
        />
        {{ t('lunari.desktop-pet.scenarios.look.motion') }}
      </label>
    </FaceEditor>
  </div>
</template>
