/**
 * The faces of the model on stage, for the editor in Settings, which loads no model of its own: it asks the window she
 * stands in, and that window also tells it when the model changes.
 */
import type { PetChannelMessage } from './pet-channel'

import { useBroadcastChannel } from '@vueuse/core'
import { onMounted, shallowRef, watch } from 'vue'

import { PET_CHANNEL } from './pet-channel'

export function useModelFaces() {
  const { data, post } = useBroadcastChannel<PetChannelMessage, PetChannelMessage>({ name: PET_CHANNEL })
  /** Each emotion with its variants, none when it has one face. Undefined until the stage answers. */
  const faces = shallowRef<Record<string, string[]>>()
  /** The body clips of the model. Undefined until the stage answers. */
  const clips = shallowRef<string[]>()

  watch(data, (message) => {
    // A stage without a model answers with no faces: that tells nothing about what the pack can use.
    if (message?.type === 'faces' && Object.keys(message.emotions).length > 0) {
      faces.value = message.emotions
      clips.value = message.clips
    }
  })

  onMounted(() => post({ type: 'faces-request' }))

  return { faces, clips, refresh: () => post({ type: 'faces-request' }) }
}
