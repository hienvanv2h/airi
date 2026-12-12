import { describe, expect, it } from 'vitest'

import { chunkText, cleanReplyText, readingMs, splitSentences } from './bubble-text'

describe('splitSentences', () => {
  it('keeps the unfinished end apart', () => {
    expect(splitSentences('Hi there. How are')).toEqual({ complete: ['Hi there.'], rest: 'How are' })
  })

  it('ends sentences at marks, ellipses and line breaks', () => {
    expect(splitSentences('Ơ! Đi đâu vậy? Phù… Được rồi\nXong.')).toEqual({
      complete: ['Ơ!', 'Đi đâu vậy?', 'Phù…', 'Được rồi', 'Xong.'],
      rest: '',
    })
  })

  it('does not end at a dot inside a number', () => {
    expect(splitSentences('It costs 1.5 dollars')).toEqual({ complete: [], rest: 'It costs 1.5 dollars' })
  })

  it('keeps a closing quote with its sentence', () => {
    expect(splitSentences('She said "no." Then left')).toEqual({ complete: ['She said "no."'], rest: 'Then left' })
  })
})

describe('chunkText', () => {
  it('leaves a short text whole', () => {
    expect(chunkText('Hello', 10)).toEqual(['Hello'])
  })

  it('cuts at a comma, then at a space', () => {
    expect(chunkText('one two three, four five six seven', 20)).toEqual(['one two three,', 'four five six seven'])
    expect(chunkText('aaaa bbbb cccc dddd eeee', 12)).toEqual(['aaaa bbbb', 'cccc dddd', 'eeee'])
  })

  it('cuts a long word where it must', () => {
    expect(chunkText('x'.repeat(25), 10)).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)])
  })
})

describe('cleanReplyText', () => {
  it('drops ACT tokens and emphasis', () => {
    expect(cleanReplyText('<|ACT:{"emotion":"happy"}|> **Chào** anh!')).toBe('Chào anh!')
  })
})

describe('readingMs', () => {
  it('grows with the text within bounds', () => {
    expect(readingMs('Ơ')).toBe(2_000)
    expect(readingMs('x'.repeat(40))).toBe(3_400)
    expect(readingMs('x'.repeat(500))).toBe(7_000)
  })
})
