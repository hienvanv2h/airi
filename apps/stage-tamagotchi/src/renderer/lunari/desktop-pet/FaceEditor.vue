<script setup lang="ts" generic="Face extends PackFace">
/**
 * Picks one face of the model in the scenario editor: an emotion, and the variants she picks from. The first row holds
 * the label slot, the emotion and the default slot for extras of the caller; the variants and a warning come below.
 *
 * A new emotion hands back a face with that emotion alone, since variants belong to an emotion; the caller adds its
 * extras back. A toggled variant hands back the same face, extras and all, with the new list.
 */
import type { PackFace } from '../../../shared/lunari/desktop-pet-pack'

import { Select } from '@proj-airi/ui'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { faceWarning } from './pack-editor'

const props = defineProps<{
  modelValue: Face | undefined
  /** The faces of the model on stage; undefined while unknown. */
  faces?: Record<string, string[]>
  /** The label of the choice of no face, which means something else to each caller. */
  noneLabel: string
  readOnly?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [face: PackFace | Face | undefined]
}>()

const { t } = useI18n()

/** Reka UI takes no empty value, so "no face" has a name of its own. */
const NONE = '__none__'

const options = computed(() => {
  const known = Object.keys(props.faces ?? {}).sort()
  const current = props.modelValue?.emotion
  // A face the model lacks stays on the list, so the choice never goes blank.
  const names = current && !known.includes(current) ? [...known, current] : known
  return [{ label: props.noneLabel, value: NONE }, ...names.map(name => ({ label: name, value: name }))]
})

const variants = computed(() => props.modelValue ? props.faces?.[props.modelValue.emotion] ?? [] : [])
const warning = computed(() => props.modelValue ? faceWarning(props.modelValue, props.faces) : undefined)

function setEmotion(value: string) {
  if (value === NONE)
    emit('update:modelValue', undefined)
  else if (value !== props.modelValue?.emotion)
    emit('update:modelValue', { emotion: value })
}

function toggle(variant: string) {
  const face = props.modelValue
  if (!face)
    return
  const chosen = face.variants ?? []
  const next = chosen.includes(variant) ? chosen.filter(name => name !== variant) : [...chosen, variant]
  emit('update:modelValue', { ...face, variants: next })
}

function chosen(variant: string) {
  return props.modelValue?.variants?.includes(variant) ?? false
}
</script>

<template>
  <div :class="['flex flex-col gap-1.5']">
    <div :class="['flex flex-wrap items-center gap-2']">
      <slot name="label" />
      <div :class="['w-40 shrink-0']">
        <Select
          size="sm"
          :model-value="props.modelValue?.emotion ?? NONE"
          :options="options"
          :disabled="props.readOnly"
          @update:model-value="value => setEmotion(String(value))"
        />
      </div>
      <slot />
    </div>

    <div v-if="variants.length > 0" :class="['flex flex-wrap items-center gap-1.5']">
      <button
        v-for="variant in variants"
        :key="variant"
        type="button"
        :disabled="props.readOnly"
        :aria-pressed="chosen(variant)"
        :class="[
          'rounded-full px-2.5 py-0.5 text-xs transition-colors',
          'border disabled:cursor-default',
          chosen(variant)
            ? 'border-primary-500 bg-primary-500/15 text-primary-700 dark:text-primary-300'
            : 'border-neutral-300 text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:text-neutral-300',
        ]"
        @click="toggle(variant)"
      >
        {{ variant }}
      </button>
      <span v-if="!props.modelValue?.variants?.length" :class="['text-xs text-neutral-500 dark:text-neutral-400']">
        {{ t('lunari.desktop-pet.scenarios.look.any-variant') }}
      </span>
    </div>

    <span v-if="warning" :class="['text-xs text-amber-600 dark:text-amber-400']">
      {{ t(`lunari.desktop-pet.scenarios.look.warning.${warning}`) }}
    </span>
  </div>
</template>
