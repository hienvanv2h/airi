/**
 * Speaks a line with the voice of the character in use, for the scenario editor: the speech provider, model and voice
 * of the active card, through the same provider instance and `generateSpeech` call as the speech of upstream.
 */
import type { SpeechProvider } from '@proj-airi/provider-inference'

import { useAiriCardStore } from '@proj-airi/stage-ui/stores/modules/airi-card'
import { toSpeechRequestOptions } from '@proj-airi/stage-ui/stores/modules/speech'
import { useProviderConfigStore } from '@proj-airi/stage-ui/stores/providers/config'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { generateSpeech } from '@xsai/audio'
import { XSAIError } from '@xsai/shared'
import { computed, toRaw } from 'vue'

/** The speech of a card, as `getModules` resolves it, with the model and voice it falls back to. */
interface CardSpeech {
  provider: string
  model: string
  voice: string
  config: Record<string, unknown>
}

/** The TTS server gave no answer at all, so it is most likely not running. */
export class TtsUnreachableError extends Error {
  override name = 'TtsUnreachableError'
  constructor(readonly baseURL: string, cause?: unknown) {
    super(`no answer from ${baseURL}`, { cause })
  }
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
   * The voice of the character as bytes of sound. The emotion goes along to an OpenAI-compatible server, where the
   * local voice server picks the voice of the character that suits it.
   *
   * @throws TtsUnreachableError when the provider cannot be reached at all; otherwise whatever the provider throws.
   */
  async function synthesize(text: string, emotion?: string): Promise<Uint8Array> {
    const current = speech.value
    if (!current)
      throw new Error('the character in use has no speech voice')
    const client = await providers.getProviderInstance<SpeechProvider>(current.provider)
    const compatible = current.provider.startsWith('openai-compatible')
    // NOTICE: `emotion` is no OpenAI field. Only an OpenAI-compatible server gets it: OpenAI itself refuses unknown fields.
    const { extraOptions, providerOptions } = toSpeechRequestOptions({ ...current.config, ...(compatible && emotion ? { emotion } : {}) })
    const model = client.speech(current.model, extraOptions)
    const request = { input: text, voice: current.voice, providerOptions }
    const speak = async (options: typeof request) => new Uint8Array(await (await generateSpeech(model, options)).arrayBuffer())
    try {
      if (!compatible)
        return await speak(request)
      // NOTICE: xsAI asks for mp3 unless told otherwise, and refuses an answer of any other type after the server made it.
      // The local voice server only speaks wav, so ask for that first: each line is then made once.
      try {
        return await speak({ ...request, providerOptions: { ...providerOptions, speech: { ...providerOptions?.speech, outputFormat: 'wav' } } })
      }
      catch (error) {
        if (!(error instanceof XSAIError) || error.code !== 'invalid-response')
          throw error
        return await speak(request)
      }
    }
    catch (error) {
      // No answer came at all: the server is down or the address is wrong.
      if (error instanceof XSAIError && error.code === 'network-error')
        throw new TtsUnreachableError(String(current.config.baseUrl ?? current.config.baseURL ?? ''), error)
      throw error
    }
  }

  return {
    /** The name of the voice, such as `Alisa`, or undefined when the character has none. */
    voiceName: computed(() => speech.value?.voice),
    synthesize,
  }
}
