<script setup lang="ts">
import type { PackFace, PackLine, PackLook, ReactionTrigger } from '../../../../../shared/lunari/desktop-pet-pack'

import { errorMessageFrom } from '@moeru/std'
import { Button, Callout, Dialog, DoubleCheckButton, FieldInput, FieldSelect, IconButton, Input } from '@proj-airi/ui'
import { useSessionStorage } from '@vueuse/core'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'

import FaceEditor from '../../../../lunari/desktop-pet/FaceEditor.vue'
import LookEditor from '../../../../lunari/desktop-pet/LookEditor.vue'
import MotionSelect from '../../../../lunari/desktop-pet/MotionSelect.vue'
import VowelStrip from '../../../../lunari/desktop-pet/VowelStrip.vue'
import HelpTip from '../../../../lunari/shared/HelpTip.vue'

import { DEFAULT_PACK_ID, MAX_DELAY_MS, PACK_ID_PATTERN, REACTION_TRIGGERS } from '../../../../../shared/lunari/desktop-pet-pack'
import { defaultPackLanguage } from '../../../../lunari/desktop-pet/default-pack'
import { MOTION_STATES, motionFilesOf, motionName } from '../../../../lunari/desktop-pet/motion-file'
import { delayOf, lineEmotion, lineWarning, LOOK_MOMENTS, lookOf, PACK_LANGUAGES, setLook, triggerOf, withLineFace } from '../../../../lunari/desktop-pet/pack-editor'
import { useDesktopPetSettings } from '../../../../lunari/desktop-pet/settings'
import { TtsUnreachableError, useCardVoice } from '../../../../lunari/desktop-pet/use-card-voice'
import { useLineVoices, VoiceError } from '../../../../lunari/desktop-pet/use-line-voices'
import { useModelFaces } from '../../../../lunari/desktop-pet/use-model-faces'
import { MotionError, useMotionFiles } from '../../../../lunari/desktop-pet/use-motion-files'
import { usePackEditor } from '../../../../lunari/desktop-pet/use-pack-editor'
import { voiceFileName } from '../../../../lunari/desktop-pet/voice-file'

const { t, locale } = useI18n()
const { activePack, lineLanguage } = useDesktopPetSettings()
const builtInLanguage = () => defaultPackLanguage(lineLanguage.value, locale.value)
const editor = usePackEditor({ activePack, builtInLanguage })
const { packs, editingId, draft, readOnly, saveState, saveError } = editor

/** The pack the select shows; choosing one opens it. */
const selectedId = ref(DEFAULT_PACK_ID)
onMounted(async () => {
  await editor.refresh()
  selectedId.value = activePack.value
  await editor.open(activePack.value)
})
watch(selectedId, (id) => {
  if (id !== editingId.value)
    void editor.open(id)
})
// Opening can land elsewhere, as when a pack cannot be read, or after New and Duplicate.
watch(editingId, (id) => {
  selectedId.value = id
})

const packOptions = computed(() => {
  // Two packs of one name are told apart by their ids.
  const named = (name: string) => packs.value.filter(pack => pack.name === name).length
  return [
    { label: t('lunari.desktop-pet.pack.built-in'), value: DEFAULT_PACK_ID },
    ...packs.value.map(pack => ({
      label: named(pack.name) > 1 ? `${pack.name} (${pack.language}) · ${pack.id}` : `${pack.name} (${pack.language})`,
      value: pack.id,
    })),
  ]
})
const languageOptions = PACK_LANGUAGES.map(language => ({ label: language.label, value: language.value as string }))
const inUse = computed(() => activePack.value === editingId.value)
/** The pack she plays, named while another one is open here: edits to that one do not show on her. */
const otherInUse = computed(() => {
  if (inUse.value || !draft.value)
    return undefined
  return packOptions.value.find(option => option.value === activePack.value)?.label ?? activePack.value
})

const busy = ref(false)
/** Runs a pack action once at a time; a failure leaves the editor as it was. */
async function act(action: () => Promise<void>) {
  if (busy.value)
    return
  busy.value = true
  try {
    await action()
  }
  finally {
    busy.value = false
  }
}

function duplicate() {
  const name = t('lunari.desktop-pet.scenarios.copy-name', { name: draft.value?.name ?? '' })
  void act(() => editor.duplicate(name))
}

function create() {
  void act(() => editor.create(t('lunari.desktop-pet.scenarios.new-name'), builtInLanguage()))
}

function remove() {
  void act(() => editor.remove())
}

// === Id ===

/** The id being typed, while the id is edited. */
const idDraft = ref<string>()
const idProblem = computed(() => {
  const id = idDraft.value?.trim() ?? ''
  if (!PACK_ID_PATTERN.test(id) || id === DEFAULT_PACK_ID)
    return 'format'
  if (id !== editingId.value && packs.value.some(pack => pack.id === id))
    return 'taken'
  return undefined
})
watch(editingId, () => {
  idDraft.value = undefined
})

function saveId() {
  const id = idDraft.value?.trim()
  if (!id || idProblem.value)
    return
  void act(async () => {
    try {
      await editor.renameId(id)
      idDraft.value = undefined
    }
    catch (error) {
      toast.error(t('lunari.desktop-pet.scenarios.id.failed', { error: errorMessageFrom(error) ?? String(error) }))
    }
  })
}

// === Pack files ===

/** A picked pack file whose id a pack here has already: the user picks how it comes in. */
const conflict = ref<{ token: string, id: string, name: string, existing: string }>()

function exportPack() {
  void act(async () => {
    try {
      const result = await editor.exportPack()
      if (result.status !== 'saved')
        return
      const hasVoices = packs.value.find(pack => pack.id === editingId.value)?.voices
      toast.success(t('lunari.desktop-pet.scenarios.archive.exported', { path: result.path }), {
        description: hasVoices ? t('lunari.desktop-pet.scenarios.archive.voice-rights') : undefined,
        duration: hasVoices ? 10_000 : undefined,
      })
    }
    catch (error) {
      toast.error(t('lunari.desktop-pet.scenarios.archive.export-failed', { error: errorMessageFrom(error) ?? String(error) }))
    }
  })
}

async function finishImport(token: string, mode: 'replace' | 'copy') {
  conflict.value = undefined
  try {
    await editor.importPack(token, mode)
    toast.success(t('lunari.desktop-pet.scenarios.archive.imported', { name: draft.value?.name ?? '' }))
  }
  catch (error) {
    toast.error(t('lunari.desktop-pet.scenarios.archive.import-failed', { error: errorMessageFrom(error) ?? String(error) }))
  }
}

function importPack() {
  void act(async () => {
    if (conflict.value)
      await editor.dropImport(conflict.value.token)
    conflict.value = undefined
    try {
      const picked = await editor.pickImport()
      if (picked.status === 'cancelled')
        return
      if (picked.status === 'invalid') {
        toast.error(t('lunari.desktop-pet.scenarios.archive.invalid'), { description: picked.issues.slice(0, 4).join('\n'), duration: 10_000 })
        return
      }
      if (picked.exists)
        conflict.value = { token: picked.token, id: picked.id, name: picked.name, existing: packs.value.find(pack => pack.id === picked.id)?.name ?? picked.id }
      else
        await finishImport(picked.token, 'copy')
    }
    catch (error) {
      toast.error(t('lunari.desktop-pet.scenarios.archive.import-failed', { error: errorMessageFrom(error) ?? String(error) }))
    }
  })
}

function resolveConflict(mode: 'replace' | 'copy' | 'drop') {
  const pending = conflict.value
  if (!pending)
    return
  if (mode === 'drop') {
    conflict.value = undefined
    void editor.dropImport(pending.token)
    return
  }
  void act(() => finishImport(pending.token, mode))
}

const { faces, clips } = useModelFaces()

function lookOfTrigger(trigger: ReactionTrigger): PackLook {
  return draft.value ? lookOf(draft.value, trigger) : {}
}

function setLookOf(trigger: ReactionTrigger, look: PackLook) {
  if (draft.value && !readOnly.value)
    setLook(draft.value, trigger, look)
}

/** Whether a pack of the user's leaves the look of a situation to the built-in pack. */
function inheritsLook(trigger: ReactionTrigger) {
  return !readOnly.value && !draft.value?.triggers[trigger]?.look
}

/** What a look that is not set follows: getting up goes on from the fall, if the pack gives that a look. */
function inheritedLook(trigger: ReactionTrigger) {
  return trigger === 'get-up' && draft.value?.triggers['land-hard']?.look
    ? t('lunari.desktop-pet.scenarios.look.inherited-fall')
    : t('lunari.desktop-pet.scenarios.look.inherited')
}

/** The look in one line, such as "surprised → happy (laugh) → happy". */
function lookSummary(trigger: ReactionTrigger) {
  const look = lookOfTrigger(trigger)
  return LOOK_MOMENTS[trigger].map((moment) => {
    const face = look[moment]
    if (!face)
      return '—'
    return face.variants?.length ? `${face.emotion} (${face.variants.join(', ')})` : face.emotion
  }).join(' → ')
}

/** A pack of the user's shows the face of every line; the read-only built-in pack only a face that is set. */
function lineFaceShown(line: PackLine) {
  return !readOnly.value || !!line.expression
}

function setLineFace(line: PackLine, face: PackFace | undefined) {
  if (readOnly.value)
    return
  if (face)
    line.expression = face
  else
    delete line.expression
}

function previewLine(trigger: ReactionTrigger, line: PackLine) {
  editor.preview(line, withLineFace(lookOfTrigger(trigger), trigger, line.expression), trigger)
}

function linesOf(trigger: ReactionTrigger): PackLine[] {
  return draft.value?.triggers[trigger]?.lines ?? []
}

// === Folding ===

/** The situations that are open. A pack can hold over a hundred lines, so they start folded; kept until the app closes. */
const openTriggers = useSessionStorage<ReactionTrigger[]>('lunari/desktop-pet/scenarios/open', [])
const allOpen = computed(() => REACTION_TRIGGERS.every(trigger => openTriggers.value.includes(trigger)))

function toggleTrigger(trigger: ReactionTrigger) {
  openTriggers.value = openTriggers.value.includes(trigger)
    ? openTriggers.value.filter(open => open !== trigger)
    : [...openTriggers.value, trigger]
}

function toggleAll() {
  openTriggers.value = allOpen.value ? [] : [...REACTION_TRIGGERS]
}

/** Folds a situation from its end, and brings its title back into view, which may be far above by then. */
async function foldFromEnd(trigger: ReactionTrigger, event: MouseEvent) {
  const section = (event.currentTarget as HTMLElement | null)?.closest('section')
  toggleTrigger(trigger)
  await nextTick()
  section?.scrollIntoView({ block: 'center' })
}

/** The lines that say why they need a look, counted on the title so that folding does not hide them. */
function problemsOf(trigger: ReactionTrigger) {
  return linesOf(trigger).filter(line => lineWarning(line) || voiceStateOf(line) === 'missing').length
}

function cooldownOf(trigger: ReactionTrigger) {
  return draft.value?.triggers[trigger]?.cooldownMs ?? 1_500
}

function setCooldown(trigger: ReactionTrigger, value: number | undefined) {
  if (draft.value && !readOnly.value)
    triggerOf(draft.value, trigger).cooldownMs = value ?? 1_500
}

function setDelay(trigger: ReactionTrigger, value: number | undefined) {
  if (draft.value && !readOnly.value)
    triggerOf(draft.value, trigger).delayMs = value
}

function addLine(trigger: ReactionTrigger) {
  if (draft.value && !readOnly.value)
    triggerOf(draft.value, trigger).lines.push({ text: '', weight: 1 })
}

// === Voices ===

const lineVoices = useLineVoices({ packId: editingId, draft, readOnly })
const cardVoice = useCardVoice()
const motionFiles = useMotionFiles({ packId: editingId, draft })

function removeLine(trigger: ReactionTrigger, index: number) {
  if (!draft.value || readOnly.value)
    return
  const [removed] = triggerOf(draft.value, trigger).lines.splice(index, 1)
  void lineVoices.release(removed?.voice)
  void motionFiles.release(removed?.motion)
}

function voiceInfoOf(line: PackLine) {
  const info = line.voice ? lineVoices.voices.get(line.voice) : undefined
  return typeof info === 'object' ? info : undefined
}

function voiceStateOf(line: PackLine) {
  const info = line.voice ? lineVoices.voices.get(line.voice) : undefined
  return typeof info === 'string' ? info : undefined
}

/** Gives a line a voice, and words what went wrong if it is refused. */
async function attachVoice(trigger: ReactionTrigger, line: PackLine, bytes: () => Promise<Uint8Array>) {
  try {
    await lineVoices.attach(trigger, line, bytes)
  }
  catch (error) {
    if (error instanceof TtsUnreachableError)
      toast.error(t('lunari.desktop-pet.scenarios.voice.error.tts-unreachable', { url: error.baseURL }))
    else if (error instanceof VoiceError)
      toast.error(t(`lunari.desktop-pet.scenarios.voice.error.${error.problem}`))
    else
      toast.error(t('lunari.desktop-pet.scenarios.voice.error.tts-failed', { error: errorMessageFrom(error) ?? String(error) }))
  }
}

function pickVoiceFile(trigger: ReactionTrigger, line: PackLine) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.wav,.ogg,.mp3,audio/wav,audio/ogg,audio/mpeg'
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    if (file)
      void attachVoice(trigger, line, async () => new Uint8Array(await file.arrayBuffer()))
  })
  input.click()
}

/** The lines TTS speaks now, so that only its button spins. */
const speaking = reactive(new Set<PackLine>())

async function generateVoice(trigger: ReactionTrigger, line: PackLine) {
  speaking.add(line)
  try {
    const emotion = draft.value ? lineEmotion(draft.value, trigger, line) : undefined
    await attachVoice(trigger, line, () => cardVoice.synthesize(line.text.trim(), emotion))
  }
  finally {
    speaking.delete(line)
  }
}

// === Motions ===

const usedMotionFiles = computed(() => draft.value ? motionFilesOf(draft.value) : [])
/** The files of the pack: those on disk, and those it names, as one that is still being written. */
const packMotionFiles = computed(() => [...new Set([...motionFiles.files.value, ...usedMotionFiles.value])].sort())
const unusedMotionFiles = computed(() => motionFiles.files.value.filter(file => !usedMotionFiles.value.includes(file)))

/** Where a motion goes: a state of the pack, or a line. */
type MotionTarget = { state: typeof MOTION_STATES[number] } | { line: PackLine }

function motionOf(target: MotionTarget) {
  return 'state' in target ? draft.value?.states[target.state] : target.line.motion
}

/** Puts a motion in its place, or none, and lets the file it had go once nothing uses it. */
function setMotion(target: MotionTarget, motion: string | undefined) {
  const current = draft.value
  if (!current || readOnly.value)
    return
  const old = motionOf(target)
  if (old === motion)
    return
  if ('state' in target) {
    if (motion)
      current.states[target.state] = motion
    else
      delete current.states[target.state]
  }
  else if (motion) {
    target.line.motion = motion
  }
  else {
    delete target.line.motion
  }
  void motionFiles.release(old)
}

function addMotion(target: MotionTarget) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.vrma'
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file)
      return
    try {
      setMotion(target, await motionFiles.add(file))
    }
    catch (error) {
      if (error instanceof MotionError)
        toast.error(t(`lunari.desktop-pet.scenarios.motion.error.${error.problem}`))
      else
        toast.error(errorMessageFrom(error) ?? String(error))
    }
  })
  input.click()
}

const saveText = computed(() => {
  if (saveState.value === 'error')
    return t('lunari.desktop-pet.scenarios.save.error', { error: saveError.value ?? '' })
  return t(`lunari.desktop-pet.scenarios.save.${saveState.value}`)
})
</script>

<template>
  <div :class="['flex flex-col gap-6', 'font-normal']">
    <p :class="['text-sm text-neutral-500 dark:text-neutral-400']">
      {{ t('lunari.desktop-pet.scenarios.description') }}
    </p>

    <section :class="['flex flex-col gap-4', 'rounded-xl p-4', 'bg-neutral-50 dark:bg-neutral-800/50']">
      <FieldSelect
        v-model="selectedId"
        :label="t('lunari.desktop-pet.scenarios.editing')"
        :options="packOptions"
        :disabled="busy"
      />
      <p v-if="otherInUse" :class="['text-sm text-amber-600 dark:text-amber-400']">
        {{ t('lunari.desktop-pet.scenarios.other-in-use', { name: otherInUse }) }}
      </p>
      <div :class="['flex flex-wrap items-center gap-2']">
        <Button
          v-if="!inUse"
          size="sm"
          icon="i-solar:check-circle-linear"
          :label="t('lunari.desktop-pet.scenarios.use')"
          :disabled="busy"
          @click="activePack = editingId"
        />
        <span v-else :class="['flex items-center gap-1', 'text-sm text-green-600 dark:text-green-400']">
          <div :class="['i-solar:check-circle-bold']" />
          {{ t('lunari.desktop-pet.scenarios.in-use') }}
        </span>
        <Button
          size="sm"
          icon="i-solar:copy-linear"
          :label="t('lunari.desktop-pet.scenarios.duplicate')"
          :disabled="busy || !draft"
          @click="duplicate"
        />
        <Button
          size="sm"
          icon="i-solar:add-circle-linear"
          :label="t('lunari.desktop-pet.scenarios.create')"
          :disabled="busy"
          @click="create"
        />
        <Button
          size="sm"
          icon="i-solar:import-linear"
          :label="t('lunari.desktop-pet.scenarios.archive.import')"
          :disabled="busy"
          @click="importPack"
        />
        <Button
          v-if="!readOnly"
          size="sm"
          icon="i-solar:export-linear"
          :label="t('lunari.desktop-pet.scenarios.archive.export')"
          :disabled="busy || !draft"
          @click="exportPack"
        />
        <DoubleCheckButton v-if="!readOnly" size="sm" :disabled="busy" @confirm="remove">
          {{ t('lunari.desktop-pet.scenarios.remove.button') }}
          <template #confirm>
            {{ t('lunari.desktop-pet.scenarios.remove.confirm') }}
          </template>
          <template #cancel>
            {{ t('lunari.desktop-pet.scenarios.remove.cancel') }}
          </template>
        </DoubleCheckButton>
      </div>

      <Callout v-if="conflict" theme="orange" :label="t('lunari.desktop-pet.scenarios.archive.conflict.title', { name: conflict.name })">
        <div :class="['flex flex-col gap-2']">
          <span>{{ t('lunari.desktop-pet.scenarios.archive.conflict.description', { id: conflict.id, existing: conflict.existing }) }}</span>
          <div :class="['flex flex-wrap gap-2']">
            <Button size="sm" :label="t('lunari.desktop-pet.scenarios.archive.conflict.replace')" :disabled="busy" @click="resolveConflict('replace')" />
            <Button size="sm" :label="t('lunari.desktop-pet.scenarios.archive.conflict.copy')" :disabled="busy" @click="resolveConflict('copy')" />
            <Button size="sm" variant="secondary" :label="t('lunari.desktop-pet.scenarios.archive.conflict.cancel')" :disabled="busy" @click="resolveConflict('drop')" />
          </div>
        </div>
      </Callout>

      <div :class="['flex flex-col gap-1']">
        <div v-if="idDraft === undefined" :class="['flex items-center gap-2', 'min-h-8']">
          <span :class="['text-sm font-semibold']">ID:</span>
          <span :class="['font-mono text-sm font-semibold', 'text-primary-600 dark:text-primary-300']">{{ editingId }}</span>
          <IconButton
            v-if="!readOnly"
            icon="i-solar:pen-linear"
            :title="t('lunari.desktop-pet.scenarios.id.edit')"
            :disabled="busy || !draft"
            @click="idDraft = editingId"
          />
        </div>
        <template v-else>
          <div :class="['flex flex-wrap items-center gap-2']">
            <span :class="['text-sm font-semibold']">ID:</span>
            <div :class="['w-60']">
              <Input v-model="idDraft" :class="['font-mono']" @keydown.enter="saveId" @keydown.esc="idDraft = undefined" />
            </div>
            <Button size="sm" :label="t('lunari.desktop-pet.scenarios.id.save')" :disabled="busy || !!idProblem" @click="saveId" />
            <Button size="sm" variant="secondary" :label="t('lunari.desktop-pet.scenarios.id.cancel')" :disabled="busy" @click="idDraft = undefined" />
          </div>
          <span
            :class="[
              'text-xs',
              idProblem === 'taken' ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500 dark:text-neutral-400',
            ]"
          >
            {{ t(`lunari.desktop-pet.scenarios.id.${idProblem === 'taken' ? 'taken' : 'hint'}`) }}
          </span>
        </template>
      </div>

      <Callout v-if="readOnly" theme="orange" :label="t('lunari.desktop-pet.scenarios.read-only.title')">
        {{ t('lunari.desktop-pet.scenarios.read-only.description') }}
      </Callout>
      <template v-else-if="draft">
        <FieldInput v-model="draft.name" :label="t('lunari.desktop-pet.scenarios.name')" />
        <FieldSelect v-model="draft.language" :label="t('lunari.desktop-pet.scenarios.language')" :options="languageOptions" />
        <div :class="['flex flex-col gap-2']">
          <div :class="['flex items-center gap-1']">
            <span :class="['text-sm font-medium']">{{ t('lunari.desktop-pet.scenarios.motion.body') }}</span>
            <HelpTip :text="t('lunari.desktop-pet.scenarios.motion.body-help')" />
          </div>
          <MotionSelect
            v-for="state in MOTION_STATES"
            :key="state"
            :model-value="draft.states[state]"
            :files="packMotionFiles"
            :unused="unusedMotionFiles"
            :clips="clips"
            :none-label="t('lunari.desktop-pet.scenarios.motion.none-state')"
            :adding="motionFiles.adding.value"
            @update:model-value="motion => setMotion({ state }, motion)"
            @add="addMotion({ state })"
          >
            <template #label>
              <span :class="['w-36 shrink-0', 'text-xs text-neutral-500 dark:text-neutral-400']">
                {{ t(`lunari.desktop-pet.scenarios.motion.${state}`) }}
              </span>
            </template>
            <IconButton
              icon="i-solar:play-bold"
              :title="t('lunari.desktop-pet.scenarios.preview')"
              :disabled="state === 'hang' && !draft.states.hang"
              @click="editor.previewMotion(state, draft.states[state])"
            />
          </MotionSelect>
        </div>
        <span
          :class="[
            'text-xs',
            saveState === 'error' ? 'text-red-600 dark:text-red-400' : 'text-neutral-500 dark:text-neutral-400',
          ]"
        >{{ saveText }}</span>
      </template>
    </section>

    <template v-if="draft">
      <div :class="['flex items-center justify-between gap-3']">
        <span :class="['font-medium']">{{ t('lunari.desktop-pet.scenarios.situations.title') }}</span>
        <Button
          size="sm"
          variant="secondary"
          :icon="allOpen ? 'i-solar:double-alt-arrow-up-linear' : 'i-solar:double-alt-arrow-down-linear'"
          :label="allOpen ? t('lunari.desktop-pet.scenarios.situations.collapse-all') : t('lunari.desktop-pet.scenarios.situations.expand-all')"
          @click="toggleAll"
        />
      </div>
      <section
        v-for="trigger in REACTION_TRIGGERS"
        :key="trigger"
        :class="['flex flex-col gap-3', 'rounded-xl p-4', 'border border-neutral-200 dark:border-neutral-800']"
      >
        <div :class="['flex flex-wrap items-start justify-between gap-3']">
          <button
            type="button"
            :class="['flex min-w-0 flex-1 items-start gap-2', 'rounded-md text-left outline-none', 'focus-visible:ring-2 focus-visible:ring-primary-400']"
            :aria-expanded="openTriggers.includes(trigger)"
            @click="toggleTrigger(trigger)"
          >
            <div :class="['i-solar:alt-arrow-right-linear', 'mt-1 size-4 shrink-0 transition-transform', openTriggers.includes(trigger) ? 'rotate-90' : '']" />
            <span :class="['flex min-w-0 flex-col gap-1']">
              <span :class="['font-medium']">{{ t(`lunari.desktop-pet.scenarios.triggers.${trigger}.title`) }}</span>
              <span :class="['text-xs text-neutral-500 dark:text-neutral-400']">
                {{ t(`lunari.desktop-pet.scenarios.triggers.${trigger}.description`) }}
              </span>
            </span>
            <span :class="['ml-auto flex shrink-0 flex-col items-end gap-1', 'pt-0.5 text-xs text-neutral-500 dark:text-neutral-400']">
              <span>{{ t('lunari.desktop-pet.scenarios.situations.lines', { count: linesOf(trigger).length }) }}</span>
              <span v-if="problemsOf(trigger)" :class="['text-amber-600 dark:text-amber-400']">
                {{ t('lunari.desktop-pet.scenarios.situations.problems', { count: problemsOf(trigger) }) }}
              </span>
            </span>
          </button>
          <div v-if="openTriggers.includes(trigger)" :class="['flex shrink-0 flex-col items-end gap-2', 'text-xs text-neutral-500 dark:text-neutral-400']">
            <label :class="['flex items-center gap-2']">
              <span :class="['whitespace-nowrap']">{{ t('lunari.desktop-pet.scenarios.delay') }}</span>
              <HelpTip :text="t('lunari.desktop-pet.scenarios.delay-help')" />
              <div :class="['w-24']">
                <Input
                  type="number"
                  size="sm"
                  min="0"
                  :max="MAX_DELAY_MS"
                  step="100"
                  :model-value="draft ? delayOf(draft, trigger) : 0"
                  :disabled="readOnly"
                  @update:model-value="value => setDelay(trigger, value)"
                />
              </div>
            </label>
            <label :class="['flex items-center gap-2']">
              <span :class="['whitespace-nowrap']">{{ t('lunari.desktop-pet.scenarios.cooldown') }}</span>
              <HelpTip :text="t('lunari.desktop-pet.scenarios.cooldown-help')" />
              <div :class="['w-24']">
                <Input
                  type="number"
                  size="sm"
                  :model-value="cooldownOf(trigger)"
                  :disabled="readOnly"
                  @update:model-value="value => setCooldown(trigger, value)"
                />
              </div>
            </label>
          </div>
        </div>

        <template v-if="openTriggers.includes(trigger)">
          <details :class="['group rounded-lg px-3 py-2', 'bg-neutral-50 dark:bg-neutral-800/50']">
            <summary :class="['flex cursor-pointer list-none items-center gap-2', 'text-sm']">
              <div :class="['i-solar:alt-arrow-right-linear', 'size-4 shrink-0 transition-transform group-open:rotate-90']" />
              <span :class="['shrink-0 font-medium']">{{ t('lunari.desktop-pet.scenarios.look.title') }}</span>
              <span :class="['min-w-0 truncate', 'text-neutral-500 dark:text-neutral-400']">{{ lookSummary(trigger) }}</span>
              <span v-if="inheritsLook(trigger)" :class="['shrink-0', 'text-xs text-neutral-400 dark:text-neutral-500']">
                · {{ inheritedLook(trigger) }}
              </span>
            </summary>
            <div :class="['flex flex-col gap-3', 'pt-3']">
              <LookEditor
                :model-value="lookOfTrigger(trigger)"
                :moments="LOOK_MOMENTS[trigger]"
                :faces="faces"
                :read-only="readOnly"
                @update:model-value="look => setLookOf(trigger, look)"
              />
              <span v-if="!faces" :class="['text-xs text-neutral-500 dark:text-neutral-400']">
                {{ t('lunari.desktop-pet.scenarios.look.unknown') }}
              </span>
              <Button
                size="sm"
                :class="['self-start']"
                icon="i-solar:play-bold"
                :label="t('lunari.desktop-pet.scenarios.look.preview')"
                @click="editor.preview(undefined, lookOfTrigger(trigger))"
              />
            </div>
          </details>

          <div
            v-for="(line, index) in linesOf(trigger)"
            :key="index"
            :class="['flex flex-col gap-1', index > 0 ? 'border-t border-neutral-300 pt-4 mt-1 dark:border-neutral-700' : '']"
          >
            <div :class="['flex items-center gap-2']">
              <div :class="['min-w-0 flex-1']">
                <Input
                  v-model="line.text"
                  :disabled="readOnly"
                  :placeholder="t('lunari.desktop-pet.scenarios.line-placeholder')"
                />
              </div>
              <HelpTip :text="t('lunari.desktop-pet.scenarios.weight')" side="left">
                <div :class="['w-16 shrink-0']">
                  <Input
                    v-model="line.weight"
                    type="number"
                    :disabled="readOnly"
                  />
                </div>
              </HelpTip>
              <IconButton
                icon="i-solar:play-bold"
                :title="t('lunari.desktop-pet.scenarios.preview')"
                :disabled="!!lineWarning(line)"
                @click="previewLine(trigger, line)"
              />
              <IconButton
                v-if="!readOnly"
                icon="i-solar:trash-bin-minimalistic-linear"
                :title="t('lunari.desktop-pet.scenarios.delete-line')"
                @click="removeLine(trigger, index)"
              />
            </div>
            <FaceEditor
              v-if="lineFaceShown(line)"
              :class="['pl-2']"
              :model-value="line.expression"
              :faces="faces"
              :none-label="t('lunari.desktop-pet.scenarios.line-face.none')"
              :read-only="readOnly"
              @update:model-value="face => setLineFace(line, face)"
            >
              <template #label>
                <span :class="['w-36 shrink-0', 'text-xs text-neutral-500 dark:text-neutral-400']">
                  {{ t('lunari.desktop-pet.scenarios.line-face.title') }}
                </span>
              </template>
            </FaceEditor>
            <div v-if="!readOnly" :class="['flex flex-col gap-1.5', 'pl-2']">
              <div :class="['flex items-center gap-2', 'min-h-7']">
                <span :class="['w-36 shrink-0', 'text-xs text-neutral-500 dark:text-neutral-400']">
                  {{ t('lunari.desktop-pet.scenarios.voice.title') }}
                </span>
                <span
                  v-if="line.voice"
                  :class="[
                    'flex min-w-0 items-center gap-1', 'text-xs',
                    voiceStateOf(line) === 'missing' ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-600 dark:text-neutral-300',
                  ]"
                >
                  <div :class="['i-solar:soundwave-linear', 'shrink-0']" />
                  <span :class="['truncate']">{{ voiceFileName(line.voice) }}</span>
                  <span v-if="voiceInfoOf(line)" :class="['shrink-0 text-neutral-500 dark:text-neutral-400']">· {{ voiceInfoOf(line)!.duration.toFixed(1) }} s</span>
                  <span v-if="voiceStateOf(line) === 'missing'" :class="['shrink-0']">· {{ t('lunari.desktop-pet.scenarios.voice.missing') }}</span>
                </span>
                <span v-else :class="['text-xs text-neutral-500 dark:text-neutral-400']">{{ t('lunari.desktop-pet.scenarios.voice.none') }}</span>
                <IconButton
                  v-if="line.voice"
                  icon="i-solar:close-circle-linear"
                  :title="t('lunari.desktop-pet.scenarios.voice.remove')"
                  :disabled="lineVoices.busy.has(line)"
                  @click="lineVoices.detach(line)"
                />
              </div>
              <div :class="['flex flex-wrap items-center gap-2', 'pl-38']">
                <Button
                  size="sm"
                  icon="i-solar:upload-minimalistic-linear"
                  :label="t('lunari.desktop-pet.scenarios.voice.choose')"
                  :loading="lineVoices.busy.has(line) && !speaking.has(line)"
                  :disabled="lineVoices.busy.has(line)"
                  @click="pickVoiceFile(trigger, line)"
                />
                <Button
                  size="sm"
                  icon="i-solar:magic-stick-3-linear"
                  :label="cardVoice.voiceName.value ? t('lunari.desktop-pet.scenarios.voice.tts', { voice: cardVoice.voiceName.value }) : t('lunari.desktop-pet.scenarios.voice.tts-none')"
                  :loading="speaking.has(line)"
                  :disabled="!cardVoice.voiceName.value || !!lineWarning(line) || lineVoices.busy.has(line)"
                  @click="generateVoice(trigger, line)"
                />
              </div>
              <div v-if="voiceInfoOf(line)" :class="['pl-38']">
                <VowelStrip :track="voiceInfoOf(line)!.track" />
              </div>
              <MotionSelect
                :model-value="line.motion"
                :files="packMotionFiles"
                :unused="unusedMotionFiles"
                :clips="clips"
                :none-label="t('lunari.desktop-pet.scenarios.motion.none-line')"
                :adding="motionFiles.adding.value"
                @update:model-value="motion => setMotion({ line }, motion)"
                @add="addMotion({ line })"
              >
                <template #label>
                  <span :class="['w-36 shrink-0', 'text-xs text-neutral-500 dark:text-neutral-400']">
                    {{ t('lunari.desktop-pet.scenarios.motion.title') }}
                  </span>
                </template>
              </MotionSelect>
            </div>
            <span v-else-if="line.voice" :class="['flex items-center gap-1', 'text-xs text-neutral-500 dark:text-neutral-400']">
              <div :class="['i-solar:soundwave-linear']" />
              {{ voiceFileName(line.voice) }}
            </span>
            <span v-if="lineWarning(line)" :class="['text-xs text-amber-600 dark:text-amber-400']">
              {{ t(`lunari.desktop-pet.scenarios.warning.${lineWarning(line)}`) }}
            </span>
          </div>

          <span v-if="linesOf(trigger).length === 0" :class="['text-xs text-neutral-500 dark:text-neutral-400']">
            {{ t('lunari.desktop-pet.scenarios.no-lines') }}
          </span>
          <div :class="['flex flex-wrap items-center justify-between gap-2']">
            <Button
              v-if="!readOnly"
              size="sm"
              icon="i-solar:add-circle-linear"
              :label="t('lunari.desktop-pet.scenarios.add-line')"
              @click="addLine(trigger)"
            />
            <Button
              size="sm"
              variant="secondary"
              :class="['ml-auto']"
              icon="i-solar:alt-arrow-up-linear"
              :label="t('lunari.desktop-pet.scenarios.situations.collapse')"
              @click="(event: MouseEvent) => foldFromEnd(trigger, event)"
            />
          </div>
        </template>
      </section>
    </template>

    <Dialog
      :model-value="!!motionFiles.asking.value"
      :title="t('lunari.desktop-pet.scenarios.motion.ask.title', { name: motionName(motionFiles.asking.value ?? '') })"
      :hide-title="false"
      size="md"
      @update:model-value="open => !open && motionFiles.keepAsked()"
    >
      <div :class="['flex flex-col gap-4', 'pt-2']">
        <p :class="['text-sm text-neutral-600 dark:text-neutral-300']">
          {{ t('lunari.desktop-pet.scenarios.motion.ask.description') }}
        </p>
        <div :class="['flex justify-end gap-2']">
          <Button size="sm" variant="secondary" :label="t('lunari.desktop-pet.scenarios.motion.ask.keep')" @click="motionFiles.keepAsked()" />
          <Button size="sm" icon="i-solar:trash-bin-minimalistic-linear" :label="t('lunari.desktop-pet.scenarios.motion.ask.delete')" @click="motionFiles.deleteAsked()" />
        </div>
      </div>
    </Dialog>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: lunari.desktop-pet.scenarios.title
  subtitleKey: lunari.desktop-pet.title
  stageTransition:
    name: slide
</route>
