/**
 * Cuts text into what fits a speech bubble, and says how long each piece stays. Pure, so it is testable.
 */

/** About four lines of the bubble. */
export const BUBBLE_MAX_CHARS = 120

const SENTENCE_END = /[.!?…。！？]+["'”’)\]]*(?=\s|$)|\n+/g

/** Removes what a reply carries for the stage, not for reading: ACT tokens and markdown emphasis. */
export function cleanReplyText(text: string) {
  return text
    .replace(/<\|[^|]*\|>/g, ' ')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Splits a text that may still grow into its finished sentences and the part after them.
 *
 * @example
 * splitSentences('Hi there. How are') // => { complete: ['Hi there.'], rest: 'How are' }
 */
export function splitSentences(text: string): { complete: string[], rest: string } {
  const complete: string[] = []
  let start = 0
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length
    const sentence = text.slice(start, end).trim()
    if (sentence)
      complete.push(sentence)
    start = end
  }
  return { complete, rest: text.slice(start).trim() }
}

/** Cuts a text into pieces of at most `max` characters, at a comma or a space when it can. */
export function chunkText(text: string, max = BUBBLE_MAX_CHARS): string[] {
  const chunks: string[] = []
  let rest = text.trim()
  while (rest.length > max) {
    const head = rest.slice(0, max + 1)
    const comma = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '))
    const space = head.lastIndexOf(' ')
    // A cut in the first half would leave a stub; a long word is cut where it is.
    const cut = comma > max / 2 ? comma + 1 : space > max / 2 ? space : max
    chunks.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest)
    chunks.push(rest)
  return chunks
}

/** How long a piece stays, so it can be read: longer for more text, within bounds. */
export function readingMs(text: string) {
  return Math.min(7_000, Math.max(2_000, 1_200 + 55 * text.length))
}
