<script setup lang="ts">
/**
 * Mounts the stage parts of the lunari modules that are on.
 *
 * The stage page renders this once, beside the stage. Each module gets the stage instance, which reaches the VRM scene
 * through `vrmViewer()`. A module that is off is not mounted, so it runs nothing.
 */
import type { WidgetStage } from '@proj-airi/stage-ui/components/scenes'

import type { CompanionIsland } from '../desktop-pet/use-companion-mode'

import { useLogg } from '@guiiai/logg'
import { watch } from 'vue'

import DesktopPet from '../desktop-pet/DesktopPet.vue'

import { useLunariModuleEnabled } from './settings'
import { useStartBelow } from './use-start-below'

const props = defineProps<{
  /** The stage of the page. It is undefined until the stage mounts. */
  stage?: InstanceType<typeof WidgetStage>
  /** The controls island of the page, so a module that hides it can tell when the user works with it. */
  controlsIsland?: CompanionIsland
}>()

const log = useLogg('lunari:stage-host').useGlobalConfig()
const desktopPetEnabled = useLunariModuleEnabled('desktop-pet')

useStartBelow()

watch(desktopPetEnabled, enabled => log.log(`desktop-pet is ${enabled ? 'on' : 'off'}`), { immediate: true })

// The VRM viewer comes and goes with the model and the renderer the user picks, so modules must follow it.
watch(() => props.stage?.vrmViewer() !== undefined, (available) => {
  log.log(`VRM viewer is ${available ? 'available' : 'gone'}`)
}, { immediate: true })
</script>

<template>
  <!-- The stage parts of the lunari modules mount here, each behind its own switch. -->
  <DesktopPet v-if="desktopPetEnabled" :stage="props.stage" :controls-island="props.controlsIsland" />
</template>
