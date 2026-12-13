/**
 * Speaks a line with the voice of the character in use, for the scenario editor: the speech provider, model and voice
 * of the active card, through the same provider instance and `generateSpeech` call as the speech of upstream.
 */
import type { SpeechProviderWithExtraOptions } from '@xsai-ext/providers/utils'

import { useAiriCardStore } from '@proj-airi/stage-ui/stores/modules/airi-card'
import { useProviderConfigStore } from '@proj-airi/stage-ui/stores/providers/config'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { generateSpeech } from '@xsai/generate-speech'
import { computed, toRaw } from 'vue'

/** The speech of a card, as `getModules` resolves it, with the model and voice it falls back to. */
interface CardSpeech {
  provider: string
  model: string
  voice: string
  config: Record<string, unknown>
}

export function useCardVoice() {
  const cards = useAiriCardStore()
  const providers = useProviderStore()
  const providerConfigs = useProviderConfigStore()

  const speech = computed<CardSpeech | undefined>(() => {
    let selection: { provider: string, model: string, voice_id: string }
    try {
      selection = cards.getModules(cards.activeCardId).speech
    }
    catch {
      return undefined
    }
    if (!selection.provider || selection.provider === 'speech-noop')
      return undefined
    const config = structuredClone(toRaw(providerConfigs.getProviderConfig(selection.provider) ?? {})) as Record<string, unknown>
    const model = selection.model || (typeof config.model === 'string' ? config.model : '')
    const voice = selection.voice_id || (typeof config.voice === 'string' ? config.voice : '')
    return model && voice ? { provider: selection.provider, model, voice, config } : undefined
  })

  /**
   * The voice of the character as bytes of sound.
   *
   * @throws When the card has no speech, or the provider fails.
   */
  async function synthesize(text: string): Promise<Uint8Array> {
    const current = speech.value
    if (!current)
      throw new Error('the character in use has no speech voice')
    const client = await providers.getProviderInstance<SpeechProviderWithExtraOptions<string, Record<string, unknown>>>(current.provider)
    const audio = await generateSpeech({ ...client.speech(current.model, current.config), input: text, voice: current.voice })
    return new Uint8Array(audio)
  }

  return {
    /** The name of the voice, such as `Alisa`, or undefined when the character has none. */
    voiceName: computed(() => speech.value?.voice),
    synthesize,
  }
}
