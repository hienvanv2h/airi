import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import { useLineTiming } from './use-line-timing'

describe('useLineTiming', () => {
  const speaking = ref(false)
  let scope = effectScope()
  const timing = () => scope.run(() => useLineTiming(speaking))!

  beforeEach(() => {
    vi.useFakeTimers()
    speaking.value = false
    scope = effectScope()
  })
  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('says a line at once without a wait, else after it', () => {
    const say = vi.fn()
    const { after } = timing()
    after(0, say)
    expect(say).toHaveBeenCalledTimes(1)
    after(500, say)
    vi.advanceTimersByTime(499)
    expect(say).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(say).toHaveBeenCalledTimes(2)
  })

  it('lets a line that must not be cut off end first', async () => {
    const say = vi.fn()
    speaking.value = true
    timing().after(100, say)
    vi.advanceTimersByTime(5_000)
    expect(say).not.toHaveBeenCalled()
    speaking.value = false
    await nextTick()
    expect(say).toHaveBeenCalledTimes(1)
  })

  it('forgets the line that waits when another comes, or when it is dropped', async () => {
    const [first, second] = [vi.fn(), vi.fn()]
    const { after, drop } = timing()
    after(500, first)
    after(500, second)
    vi.advanceTimersByTime(500)
    expect([first, second].map(say => say.mock.calls.length)).toEqual([0, 1])
    speaking.value = true
    after(0, first)
    drop()
    speaking.value = false
    await nextTick()
    expect(first).not.toHaveBeenCalled()
  })
})
