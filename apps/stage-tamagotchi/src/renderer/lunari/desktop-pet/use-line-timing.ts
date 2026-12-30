/**
 * When a reaction line is said: some time after its moment, as the pack sets it, and never over a line that must not be
 * cut off. She may be up again before her words of the fall are out.
 */
import type { Ref } from 'vue'

import { onScopeDispose, watch } from 'vue'

export function useLineTiming(speaking: Ref<boolean>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let unwatch: (() => void) | undefined

  /** Forgets the line that waits. */
  function drop() {
    clearTimeout(timer)
    unwatch?.()
    timer = unwatch = undefined
  }

  function sayWhenQuiet(say: () => void) {
    if (!speaking.value) {
      say()
      return
    }
    unwatch = watch(speaking, () => {
      drop()
      say()
    })
  }

  /** Says a line after a wait, in place of the one that waits now. Without a wait it is said at once. */
  function after(ms: number, say: () => void) {
    drop()
    if (ms <= 0)
      sayWhenQuiet(say)
    else
      timer = setTimeout(sayWhenQuiet, ms, say)
  }

  onScopeDispose(drop)

  return { after, drop }
}
