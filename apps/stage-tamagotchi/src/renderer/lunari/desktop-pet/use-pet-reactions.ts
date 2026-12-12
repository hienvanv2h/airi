/**
 * Turns grabs, throws and landings into reactions, and shows each on her face through the stage. What she says is up to
 * the caller, through `onReaction`.
 */
import type { ThreeScene } from '@proj-airi/stage-ui-three'

import type { DesktopPetMotionState, DesktopPetStateChange, DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { Reaction, ReactionFace, ReactionLook, ReactionTrigger } from './reactions'

import { createReactionChooser, REACTION_LOOKS } from './reactions'

type Stage = InstanceType<typeof ThreeScene>

/** How long the model's own clip for the emotion may hold her after she stands again. */
const AFTER_MOTION_MS = 4_000

export interface PetReactionsOptions {
  stage: () => Stage | undefined
  onReaction?: (reaction: Reaction) => void
  /** How long each trigger keeps quiet after it spoke, from the scenario pack. */
  cooldownOf?: (trigger: Reaction['trigger']) => number
}

export function usePetReactions(options: PetReactionsOptions) {
  const chooser = createReactionChooser(Math.random, options.cooldownOf)
  // The emotion held now, released when she stands again.
  let held: string | undefined
  // The grab whose `after` look shows when she stands again, unless a landing showed its own.
  let grab: ReactionTrigger | undefined
  let landed = false
  let startleTimer: ReturnType<typeof setTimeout> | undefined
  let motionTimer: ReturnType<typeof setTimeout> | undefined

  function variantOf(stage: Stage, face: ReactionFace) {
    const has = stage.expressionVariants[face.emotion] ?? []
    const usable = face.variants?.filter(variant => has.includes(variant)) ?? []
    return usable[Math.floor(Math.random() * usable.length)]
  }

  function hold(face: ReactionFace | undefined) {
    const stage = options.stage()
    if (!stage || !face || !stage.supportsExpression(face.emotion))
      return
    // A new hold replaces the resting face, so the previous one needs no release.
    stage.holdExpression(face.emotion, 1, variantOf(stage, face))
    held = face.emotion
  }

  function letGo() {
    clearTimeout(startleTimer)
    startleTimer = undefined
    if (held)
      options.stage()?.releaseExpression(held, 0)
    held = undefined
  }

  function showAfter(look: ReactionLook | undefined) {
    letGo()
    const stage = options.stage()
    const after = look?.after
    if (!stage || !after || !stage.supportsExpression(after.emotion))
      return
    // The stage shows it for a few seconds, then her resting face again.
    stage.setExpression(after.emotion, 1, variantOf(stage, after))
    if (!after.motion)
      return
    const motion = stage.playEmotionMotion(after.emotion)
    clearTimeout(motionTimer)
    // A looping clip stays held under the tag of the stage until someone lets it go.
    if (motion?.held)
      motionTimer = setTimeout(() => options.stage()?.releaseMotion('emotion'), AFTER_MOTION_MS)
  }

  function emit(reaction: Reaction | undefined) {
    if (reaction)
      options.onReaction?.(reaction)
    return reaction
  }

  /** She was grabbed by a zone: a drag has started. */
  function onGrab(zone: DesktopPetZone) {
    letGo()
    landed = false
    const reaction = emit(chooser.react({ kind: 'grab', zone }, performance.now()))
    if (!reaction)
      return
    grab = reaction.trigger
    const look = REACTION_LOOKS[reaction.trigger]
    if (look.startle) {
      hold(look.startle)
      startleTimer = setTimeout(() => {
        startleTimer = undefined
        hold(look.held)
      }, look.startle.ms)
    }
    else {
      hold(look.held)
    }
  }

  /** The main process changed what moves her. `previous` is the state before the change. */
  function onStateChanged(change: DesktopPetStateChange, previous: DesktopPetMotionState) {
    const now = performance.now()
    if (change.state === 'falling' && change.landing) {
      const reaction = emit(chooser.react({ kind: 'landing', landing: change.landing }, now))
      if (reaction) {
        landed = true
        showAfter(REACTION_LOOKS[reaction.trigger])
      }
      return
    }
    if (change.state === 'falling' && previous === 'grabbed') {
      const reaction = emit(chooser.react({ kind: 'release', thrown: change.thrown === true }, now))
      if (reaction) {
        letGo()
        hold(REACTION_LOOKS[reaction.trigger].held)
      }
      return
    }
    if (change.state === 'idle' && previous !== 'idle') {
      // Gravity off lets her stand where she was let go: that is a release too.
      if (previous === 'grabbed')
        chooser.react({ kind: 'release', thrown: false }, now)
      if (!landed)
        showAfter(grab ? REACTION_LOOKS[grab] : undefined)
      grab = undefined
      landed = false
    }
  }

  function dispose() {
    letGo()
    clearTimeout(motionTimer)
  }

  return { onGrab, onStateChanged, dispose }
}
