<script setup lang="ts">
/**
 * Edits the look of one situation in the scenario editor: for each moment it can have, an emotion of the model, the
 * variants she picks from, and the extras of the moment. Every change hands back a whole new look.
 */
import type { PackFace, PackLook } from '../../../shared/lunari/desktop-pet-pack'
import type { LookMoment } from './pack-editor'

import { Checkbox, Input, Select } from '@proj-airi/ui'
import { useI18n } from 'vue-i18n'

import { DEFAULT_STARTLE_MS, faceWarning } from './pack-editor'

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

/** Reka UI takes no empty value, so "no face" has a name of its own. */
const NONE = '__none__'

function faceOf(moment: LookMoment): PackFace | undefined {
  return props.modelValue[moment]
}

function emotionOptions(moment: LookMoment) {
  const known = Object.keys(props.faces ?? {}).sort()
  const current = faceOf(moment)?.emotion
  // A face the model lacks stays on the list, so the choice never goes blank.
  const names = current && !known.includes(current) ? [...known, current] : known
  return [
    { label: t('lunari.desktop-pet.scenarios.look.none'), value: NONE },
    ...names.map(name => ({ label: name, value: name })),
  ]
}

function variantsOf(emotion: string) {
  return props.faces?.[emotion] ?? []
}

function update(moment: LookMoment, face: PackLook[LookMoment] | undefined) {
  const next: PackLook = { ...props.modelValue }
  if (face)
    Object.assign(next, { [moment]: face })
  else
    delete next[moment]
  emit('update:modelValue', next)
}

function setEmotion(moment: LookMoment, value: string) {
  if (value === NONE) {
    update(moment, undefined)
    return
  }
  const previous = props.modelValue[moment]
  if (previous?.emotion === value)
    return
  // Variants belong to an emotion, so a new emotion starts with none chosen.
  if (moment === 'startle')
    update(moment, { emotion: value, ms: props.modelValue.startle?.ms ?? DEFAULT_STARTLE_MS })
  else if (moment === 'after')
    update(moment, { emotion: value, ...(props.modelValue.after?.motion ? { motion: true } : {}) })
  else
    update(moment, { emotion: value })
}

function toggleVariant(moment: LookMoment, variant: string) {
  const face = props.modelValue[moment]
  if (!face)
    return
  const chosen = face.variants ?? []
  const variants = chosen.includes(variant) ? chosen.filter(name => name !== variant) : [...chosen, variant]
  update(moment, { ...face, variants })
}

function setStartleMs(value: number | undefined) {
  const startle = props.modelValue.startle
  if (startle)
    update('startle', { ...startle, ms: value ?? DEFAULT_STARTLE_MS })
}

function setMotion(value: boolean) {
  const after = props.modelValue.after
  if (after)
    update('after', { ...after, motion: value })
}

function warningOf(moment: LookMoment) {
  const face = faceOf(moment)
  return face ? faceWarning(face, props.faces) : undefined
}
</script>

<template>
  <div :class="['flex flex-col gap-3']">
    <div v-for="moment in props.moments" :key="moment" :class="['flex flex-col gap-1.5']">
      <div :class="['flex flex-wrap items-center gap-2']">
        <span :class="['w-36 shrink-0', 'text-sm']">{{ t(`lunari.desktop-pet.scenarios.look.${moment}`) }}</span>
        <div :class="['w-40 shrink-0']">
          <Select
            size="sm"
            :model-value="faceOf(moment)?.emotion ?? NONE"
            :options="emotionOptions(moment)"
            :disabled="props.readOnly"
            @update:model-value="value => setEmotion(moment, String(value))"
          />
        </div>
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
      </div>

      <div
        v-if="faceOf(moment) && variantsOf(faceOf(moment)!.emotion).length > 0"
        :class="['flex flex-wrap items-center gap-1.5', 'sm:pl-38']"
      >
        <button
          v-for="variant in variantsOf(faceOf(moment)!.emotion)"
          :key="variant"
          type="button"
          :disabled="props.readOnly"
          :aria-pressed="faceOf(moment)!.variants?.includes(variant) ?? false"
          :class="[
            'rounded-full px-2.5 py-0.5 text-xs transition-colors',
            'border disabled:cursor-default',
            faceOf(moment)!.variants?.includes(variant)
              ? 'border-primary-500 bg-primary-500/15 text-primary-700 dark:text-primary-300'
              : 'border-neutral-300 text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:text-neutral-300',
          ]"
          @click="toggleVariant(moment, variant)"
        >
          {{ variant }}
        </button>
        <span :class="['text-xs text-neutral-500 dark:text-neutral-400']">
          {{ faceOf(moment)!.variants?.length ? '' : t('lunari.desktop-pet.scenarios.look.any-variant') }}
        </span>
      </div>

      <span v-if="warningOf(moment)" :class="['text-xs text-amber-600 dark:text-amber-400', 'sm:pl-38']">
        {{ t(`lunari.desktop-pet.scenarios.look.warning.${warningOf(moment)}`) }}
      </span>
    </div>
  </div>
</template>
