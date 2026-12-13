<script setup lang="ts">
/**
 * The mouth of a voice over time, before it is heard: one band for each vowel, brighter where the mouth opens for it.
 * It reads the lip sync track the way the vowel driver weighs it, the raw weight times the loudness, without smoothing.
 */
import type { LipsyncTrack } from './lipsync-track'

import { useResizeObserver } from '@vueuse/core'
import { onMounted, useTemplateRef, watch } from 'vue'

import { TRACK_CHANNELS } from './lipsync-track'

const props = defineProps<{
  track: LipsyncTrack
}>()

/** The bands from top to bottom, with the channels each reads: S is a closed "i", as the vowel driver maps it. */
const BANDS = [
  { label: 'A', channels: ['A'], color: [244, 114, 182] },
  { label: 'I', channels: ['I', 'S'], color: [96, 165, 250] },
  { label: 'U', channels: ['U'], color: [52, 211, 153] },
  { label: 'E', channels: ['E'], color: [251, 191, 36] },
  { label: 'O', channels: ['O'], color: [167, 139, 250] },
] as const

const BAND_HEIGHT = 7
const LABEL_WIDTH = 12

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

function draw() {
  const element = canvas.value
  const context = element?.getContext('2d')
  if (!element || !context)
    return
  const ratio = window.devicePixelRatio || 1
  const width = element.clientWidth
  const height = BANDS.length * BAND_HEIGHT
  element.width = Math.round(width * ratio)
  element.height = Math.round(height * ratio)
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)

  const index = (channel: string) => TRACK_CHANNELS.indexOf(channel as typeof TRACK_CHANNELS[number])
  const frames = props.track.frames
  const plot = Math.max(1, width - LABEL_WIDTH)
  const step = plot / Math.max(1, frames.length)
  context.font = '8px sans-serif'
  context.textBaseline = 'middle'
  BANDS.forEach((band, row) => {
    const y = row * BAND_HEIGHT
    context.fillStyle = 'rgba(128, 128, 128, 0.12)'
    context.fillRect(LABEL_WIDTH, y + 1, plot, BAND_HEIGHT - 2)
    context.fillStyle = 'rgba(128, 128, 128, 0.8)'
    context.fillText(band.label, 1, y + BAND_HEIGHT / 2)
    frames.forEach((frame, column) => {
      const loudness = Math.min(frame[0] * 0.9, 1) ** 0.7
      const weight = Math.max(...band.channels.map(channel => frame[index(channel)] ?? 0)) * loudness
      if (weight < 0.05)
        return
      const [r, g, b] = band.color
      context.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(1, weight * 1.4)})`
      context.fillRect(LABEL_WIDTH + column * step, y + 1, Math.max(1, step + 0.5), BAND_HEIGHT - 2)
    })
  })
}

onMounted(draw)
watch(() => props.track, draw)
useResizeObserver(canvas, draw)
</script>

<template>
  <canvas ref="canvas" :class="['block w-full', 'h-[35px]']" aria-hidden="true" />
</template>
