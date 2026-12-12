<script setup lang="ts">
/**
 * The speech bubble over her head. It points at the top of her head; a line too tall for the room above moves beside
 * the head, to the wider side. Clicks pass through it, as through the empty parts of the window.
 */
import type { PetBodyBox } from './colliders'
import type { BubbleLine } from './use-speech-bubble'

import { useElementSize, useWindowSize } from '@vueuse/core'
import { computed, ref } from 'vue'

const props = defineProps<{
  line?: BubbleLine
  /** The box of her head in the page, in CSS pixels. */
  head?: PetBodyBox
}>()

/** Room kept from the edges of the window. */
const MARGIN = 6
/** Room between the head and the bubble, where the tail points. */
const GAP = 10
/** The tail stays this far from the corners of the bubble. */
const TAIL_INSET = 14

const bubble = ref<HTMLElement>()
const { width, height } = useElementSize(bubble, undefined, { box: 'border-box' })
const view = useWindowSize()

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

const placement = computed(() => {
  const head = props.head
  const w = width.value
  const h = height.value
  if (!head || w <= 0 || h <= 0)
    return undefined
  const centerX = (head.left + head.right) / 2
  const centerY = (head.top + head.bottom) / 2

  const above = head.top - GAP - h
  if (above >= MARGIN) {
    const left = clamp(centerX - w / 2, MARGIN, view.width.value - w - MARGIN)
    return { side: 'above' as const, left, top: above, tail: clamp(centerX - left, TAIL_INSET, w - TAIL_INSET) }
  }

  const roomLeft = head.left - GAP - MARGIN
  const roomRight = view.width.value - head.right - GAP - MARGIN
  const side = roomRight >= roomLeft ? 'right' as const : 'left' as const
  if (Math.max(roomLeft, roomRight) >= w) {
    const left = side === 'right' ? head.right + GAP : head.left - GAP - w
    const top = clamp(centerY - h / 2, MARGIN, view.height.value - h - MARGIN)
    return { side, left, top, tail: clamp(centerY - top, TAIL_INSET, h - TAIL_INSET) }
  }

  // No room anywhere: keep it at the top, over the head if it must be.
  const left = clamp(centerX - w / 2, MARGIN, view.width.value - w - MARGIN)
  return { side: 'above' as const, left, top: MARGIN, tail: clamp(centerX - left, TAIL_INSET, w - TAIL_INSET) }
})

const style = computed(() => {
  const place = placement.value
  // The first frame measures the bubble out of sight.
  if (!place)
    return { left: '0px', top: '0px', visibility: 'hidden' as const }
  return { left: `${place.left}px`, top: `${place.top}px` }
})

const tailStyle = computed(() => {
  const place = placement.value
  if (!place)
    return {}
  return place.side === 'above' ? { left: `${place.tail}px` } : { top: `${place.tail}px` }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="lunari-bubble">
      <div
        v-if="props.line && props.head"
        ref="bubble"
        :class="['lunari-bubble', `lunari-bubble--${placement?.side ?? 'above'}`]"
        :style="style"
        data-lunari-bubble
      >
        <span :key="props.line.id" class="lunari-bubble__text">{{ props.line.text }}</span>
        <span class="lunari-bubble__tail" :style="tailStyle" />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lunari-bubble {
  --lunari-bubble-bg: rgb(255 255 255 / 0.95);
  --lunari-bubble-border: rgb(15 23 42 / 0.12);
  position: fixed;
  z-index: 60;
  box-sizing: border-box;
  max-width: min(300px, calc(100vw - 12px));
  width: max-content;
  padding: 6px 11px;
  border: 1px solid var(--lunari-bubble-border);
  border-radius: 13px;
  background: var(--lunari-bubble-bg);
  color: rgb(30 41 59);
  box-shadow: 0 4px 14px rgb(15 23 42 / 0.16);
  font-size: 13px;
  line-height: 1.4;
  overflow-wrap: anywhere;
  pointer-events: none;
  user-select: none;
  transform-origin: bottom center;
}

:global(html.dark) .lunari-bubble {
  --lunari-bubble-bg: rgb(30 32 40 / 0.94);
  --lunari-bubble-border: rgb(255 255 255 / 0.12);
  color: rgb(241 245 249);
}

.lunari-bubble--right {
  transform-origin: left center;
}

.lunari-bubble--left {
  transform-origin: right center;
}

.lunari-bubble__text {
  display: block;
  animation: lunari-bubble-pop 160ms ease-out;
}

.lunari-bubble__tail {
  position: absolute;
  width: 10px;
  height: 10px;
  background: var(--lunari-bubble-bg);
  border: 1px solid var(--lunari-bubble-border);
}

.lunari-bubble--above .lunari-bubble__tail {
  bottom: -6px;
  margin-left: -5px;
  border-top: none;
  border-left: none;
  transform: rotate(45deg);
}

.lunari-bubble--right .lunari-bubble__tail {
  left: -6px;
  margin-top: -5px;
  border-top: none;
  border-right: none;
  transform: rotate(45deg);
}

.lunari-bubble--left .lunari-bubble__tail {
  right: -6px;
  margin-top: -5px;
  border-bottom: none;
  border-left: none;
  transform: rotate(45deg);
}

.lunari-bubble-enter-active,
.lunari-bubble-leave-active {
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}

.lunari-bubble-enter-from,
.lunari-bubble-leave-to {
  opacity: 0;
  transform: scale(0.92);
}

@keyframes lunari-bubble-pop {
  from {
    opacity: 0.2;
  }
  to {
    opacity: 1;
  }
}
</style>
