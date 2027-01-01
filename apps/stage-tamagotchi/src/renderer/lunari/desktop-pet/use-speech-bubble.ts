/**
 * What the speech bubble says, and whether she is busy talking.
 *
 * Two sources fill it: her reaction lines, and the replies of the AI. A spoken reply arrives one sentence at a time on
 * the caption channel of the stage, as its voice starts. A reply without voice comes from the chat stream, cut into
 * sentences here. Speech is never cut off: while the AI replies, or while the line after a throw is shown, she cannot
 * be grabbed, and reaction lines stay quiet while the AI holds the bubble.
 */
import type { CaptionChannelEvent } from '@proj-airi/stage-shared'
import type { Ref } from 'vue'

import { useChatStreamStore } from '@proj-airi/stage-ui/stores/chat/stream-store'
import { useSpeechStore } from '@proj-airi/stage-ui/stores/modules/speech'
import { useVoiceStore } from '@proj-airi/stage-ui/stores/voice'
import { useBroadcastChannel, useIntervalFn } from '@vueuse/core'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'

import { chunkText, cleanReplyText, readingMs, splitSentences } from './bubble-text'

/** The caption channel of the stage; `Stage.vue` posts each spoken sentence on it. */
const CAPTION_CHANNEL = 'airi-caption-overlay'
/** A reply that shows no sign of life for this long no longer blocks grabs, in case its end got lost. */
const STALE_REPLY_MS = 20_000

export interface BubbleLine {
  text: string
  kind: 'reaction' | 'ai'
  /** Grows with each line, so the view can animate a new line with the same text. */
  id: number
}

export interface SpeechBubbleOptions {
  /** Shows the bubble at all. */
  enabled: Ref<boolean>
  /** Shows the replies of the AI in it. */
  aiReplies: Ref<boolean>
}

export function useSpeechBubble(options: SpeechBubbleOptions) {
  const voice = useVoiceStore()
  const chatStream = useChatStreamStore()
  const speech = useSpeechStore()

  const line = shallowRef<BubbleLine>()
  let queue: string[] = []
  /** Each piece of the reaction line on show stays at least this long, so the bubble lasts as long as its voice. */
  let pieceMinMs = 0
  let kind: BubbleLine['kind'] = 'reaction'
  let shownAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let nextId = 0
  /** The reaction line on show blocks grabs until it is gone, as the line after a throw does. */
  const blockingLine = ref<number>()

  const lastReplyActivity = ref(0)
  const now = ref(Date.now())
  useIntervalFn(() => now.value = Date.now(), 1_000)

  const replyRunning = computed(() => voice.activeTurns.length > 0 || chatStream.activeTurns.length > 0)
  const replyStale = computed(() => now.value - lastReplyActivity.value > STALE_REPLY_MS)
  /** The AI replies now: from its first word until the bubble has shown its last. */
  const aiActive = computed(() => (replyRunning.value && !replyStale.value) || line.value?.kind === 'ai')
  /** She is talking, and a grab would cut her off. */
  const busy = computed(() => aiActive.value || (blockingLine.value !== undefined && line.value?.id === blockingLine.value))

  function touchReply() {
    lastReplyActivity.value = Date.now()
    now.value = lastReplyActivity.value
  }

  /** The last line of an AI reply stays while the reply goes on, as more may follow. */
  function holdsLast() {
    return kind === 'ai' && replyRunning.value && !replyStale.value
  }

  function clearTimer() {
    clearTimeout(timer)
    timer = undefined
  }

  /** Moves on once the line on show has been up long enough to read, unless it must stay. */
  function advanceWhenRead() {
    clearTimer()
    const current = line.value
    if (!current)
      return
    if (queue.length === 0 && holdsLast())
      return
    const showMs = Math.max(readingMs(current.text), current.kind === 'reaction' ? pieceMinMs : 0)
    timer = setTimeout(showNext, Math.max(0, showMs - (Date.now() - shownAt)))
  }

  function showNext() {
    clearTimer()
    const text = queue.shift()
    if (text === undefined) {
      line.value = undefined
      return
    }
    nextId += 1
    line.value = { text, kind, id: nextId }
    shownAt = Date.now()
    advanceWhenRead()
  }

  /**
   * Says a reaction line, in place of the one on show. Quiet while the AI holds the bubble.
   *
   * @param text - The line.
   * @param blocking - Grabs wait until this line is gone, as after a throw.
   * @param holdMs - The line stays at least this long, as long as its voice.
   * @returns Whether the line shows.
   */
  function sayReaction(text: string, blocking = false, holdMs = 0) {
    if (!options.enabled.value || aiActive.value)
      return false
    kind = 'reaction'
    queue = chunkText(text)
    pieceMinMs = queue.length > 0 ? holdMs / queue.length : 0
    showNext()
    // The last piece of the line is the one whose end frees the grabs.
    blockingLine.value = blocking ? nextId + queue.length : undefined
    return true
  }

  function showReply(texts: string[], replace: boolean) {
    if (!options.enabled.value || !options.aiReplies.value || texts.length === 0)
      return
    const chunks = texts.flatMap(text => chunkText(text))
    const takesOver = kind !== 'ai' || replace || !line.value
    kind = 'ai'
    queue = takesOver ? chunks : [...queue, ...chunks]
    if (takesOver)
      showNext()
    else
      advanceWhenRead()
  }

  // === Spoken replies: one caption per sentence, as its voice starts ===

  let captioned = false
  const { data: caption } = useBroadcastChannel<CaptionChannelEvent, CaptionChannelEvent>({ name: CAPTION_CHANNEL })
  watch(caption, (event) => {
    if (event?.type !== 'caption-assistant')
      return
    touchReply()
    // An empty caption starts a new reply.
    if (!event.text) {
      captioned = false
      return
    }
    captioned = true
    showReply([event.text], true)
  })

  // === Replies without voice: the chat stream, cut into sentences ===

  /** The text of a message, whose content can also be a list of parts. */
  function textOf(content: string | readonly unknown[] | null | undefined) {
    if (typeof content === 'string')
      return content
    return (content ?? [])
      .map(part => (part && typeof part === 'object' && 'text' in part && typeof part.text === 'string' ? part.text : ''))
      .join('')
  }

  let streamText = ''
  let shownSentences = 0
  /** What a reply that should speak said, shown if its voice ends without one caption. */
  let unspoken: string[] = []

  /** Whether the replies of this window speak, so their captions will come. */
  function speaks() {
    return speech.enabled && speech.activeSpeechProvider !== 'speech-noop'
  }

  /**
   * The text of the reply being written: the newest turn, whatever chat it is in. The chat window can show
   * another chat than the one this window has open, so the stream of the open chat can stay empty.
   */
  const turnText = computed(() => {
    const turns = chatStream.activeTurns
    return turns.length > 0 ? cleanReplyText(textOf(turns[turns.length - 1].message.content)) : undefined
  })

  function showUnspoken() {
    if (!captioned && unspoken.length > 0)
      showReply(unspoken, true)
    unspoken = []
  }

  watch(() => chatStream.activeTurns.length > 0, (streaming, wasStreaming) => {
    touchReply()
    if (streaming && !wasStreaming) {
      captioned = false
      streamText = ''
      shownSentences = 0
      unspoken = []
      return
    }
    if (streaming || !wasStreaming || captioned)
      return
    const { complete, rest } = splitSentences(streamText)
    const all = [...complete, ...(rest ? [rest] : [])]
    if (!speaks()) {
      showReply(all.slice(shownSentences), false)
      shownSentences = complete.length
      return
    }
    unspoken = all
    // No voice runs for it: it will never speak.
    if (voice.activeTurns.length === 0)
      showUnspoken()
  })

  // A reply whose voice ends without one caption has lost its voice, as when the speech server is down.
  watch(() => voice.activeTurns.length > 0, (talking) => {
    if (!talking && chatStream.activeTurns.length === 0)
      showUnspoken()
  })

  watch(turnText, (text) => {
    if (text === undefined)
      return
    touchReply()
    streamText = text
    if (captioned || speaks())
      return
    const { complete } = splitSentences(streamText)
    showReply(complete.slice(shownSentences), false)
    shownSentences = complete.length
  })

  // The end of a reply lets its last line go once read.
  watch(replyRunning, (running) => {
    touchReply()
    if (!running)
      advanceWhenRead()
  })
  watch(replyStale, stale => stale && advanceWhenRead())

  watch(options.enabled, (enabled) => {
    if (!enabled) {
      queue = []
      showNext()
    }
  })

  onScopeDispose(() => {
    clearTimer()
  })

  return {
    /** The line on show, or undefined when the bubble is hidden. */
    line,
    busy,
    aiActive,
    sayReaction,
  }
}
