<script setup lang="ts">
import type { LunariChatShortcut, LunariChatShortcutChange } from '../../../shared/lunari/core'

import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { formatAccelerator, ShortcutFailureReasons } from '@proj-airi/stage-shared/global-shortcut'
import { Button, FieldCheckbox } from '@proj-airi/ui'
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'

import { lunariCoreGetChatShortcut, lunariCoreSetChatShortcut } from '../../../shared/lunari/core'
import { acceleratorFromKeyboardEvent } from '../../utils/shortcut-recording'

/** The chat shortcut on AIRI's own page of shortcuts, next to those of Spotlight and Push to Talk, with the same words and look. */
const { t } = useI18n()
const tt = (key: string) => t(`tamagotchi.settings.pages.system.window-shortcuts.${key}`)
const getShortcut = useElectronEventaInvoke(lunariCoreGetChatShortcut)
const setShortcut = useElectronEventaInvoke(lunariCoreSetChatShortcut)

/** The main process keeps it: it holds the keys. */
const shortcut = shallowRef<LunariChatShortcut>()
const recording = shallowRef(false)
const enabled = computed({
  get: () => shortcut.value?.enabled ?? true,
  set: enabled => void change({ enabled }),
})
const label = computed(() => {
  if (recording.value)
    return tt('actions.recording')
  return shortcut.value ? formatAccelerator(shortcut.value.accelerator).replaceAll(/Key|Digit/g, '').replaceAll('+', ' + ') : tt('empty')
})

async function change(changes: LunariChatShortcutChange) {
  try {
    const { failure, ...next } = await setShortcut(changes)
    shortcut.value = next
    if (failure === ShortcutFailureReasons.Conflict)
      toast.error(tt('errors.conflict'))
    else if (failure === ShortcutFailureReasons.Invalid)
      toast.error(tt('errors.requiresModifier'))
    else if (failure)
      toast.error(tt('errors.failed'))
  }
  catch {
    toast.error(tt('errors.failed'))
  }
}

function record(event: KeyboardEvent) {
  if (!recording.value)
    return
  event.preventDefault()
  event.stopPropagation()
  if (event.code === 'Escape') {
    recording.value = false
    return
  }
  const accelerator = acceleratorFromKeyboardEvent(event)
  if (!accelerator)
    return
  recording.value = false
  void change({ accelerator })
}

onMounted(async () => {
  try {
    shortcut.value = await getShortcut()
  }
  catch {
    toast.error(tt('errors.load'))
  }
})
</script>

<template>
  <section
    :inert="!shortcut"
    :class="['flex flex-col gap-4 rounded-lg bg-neutral-50 p-4 dark:bg-neutral-800']"
    @keydown.capture="record"
  >
    <FieldCheckbox
      v-model="enabled"
      :label="t('lunari.chat-shortcut.title')"
      :description="t('lunari.chat-shortcut.description')"
    />

    <div v-if="enabled" :class="['flex items-center gap-2']">
      <button
        type="button"
        :class="[
          'min-h-12 flex-1 rounded-lg border-2 border-solid px-3 py-2 text-left font-mono text-sm transition-colors',
          'border-neutral-100 bg-neutral-50 text-neutral-900 hover:bg-neutral-100 active:bg-neutral-200',
          'dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:hover:bg-neutral-900 dark:active:bg-neutral-800',
        ]"
        @click="recording = true"
      >
        <span :class="recording ? ['animate-pulse animate-duration-2s animate-count-infinite'] : []">
          {{ label }}
        </span>
      </button>
      <Button
        size="md"
        :label="tt('actions.reset')"
        @click="change({ accelerator: null })"
      />
    </div>

    <p v-if="shortcut?.taken" role="alert" :class="['text-xs text-red-600 leading-relaxed dark:text-red-400']">
      {{ tt('errors.conflict') }}
    </p>
  </section>
</template>
