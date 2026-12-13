<script setup lang="ts">
/**
 * A few sentences that explain a control, shown on hover or focus. The `Tooltip` of `@proj-airi/ui` is a one-line
 * label that cuts longer text, so explanations get this one: it wraps inside a narrow card.
 *
 * The slot holds the control it explains. Without one it shows an info icon that can take focus.
 */
import type { TooltipContentProps } from 'reka-ui'

import { TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui'

const props = withDefaults(defineProps<{
  text: string
  /** @default 'top' */
  side?: TooltipContentProps['side']
}>(), {
  side: 'top',
})
</script>

<template>
  <TooltipProvider :delay-duration="150">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot>
          <span
            tabindex="0"
            role="img"
            :aria-label="props.text"
            :class="[
              'i-solar:info-circle-linear', 'size-4 shrink-0 cursor-help',
              'text-neutral-400 outline-none hover:text-neutral-600 focus-visible:text-primary-500',
              'dark:text-neutral-500 dark:hover:text-neutral-300',
            ]"
          />
        </slot>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side="props.side"
          :side-offset="6"
          :collision-padding="8"
          :class="[
            'z-[10000] max-w-72 rounded-xl px-3 py-2 shadow-md',
            'whitespace-normal text-xs leading-relaxed',
            'text-neutral-700 dark:text-neutral-200',
            'bg-white dark:bg-neutral-900',
            'border border-neutral-200 dark:border-neutral-700',
          ]"
        >
          {{ props.text }}
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
