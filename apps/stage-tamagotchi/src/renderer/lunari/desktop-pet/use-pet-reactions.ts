/**
 * Turns grabs, throws and landings into reactions, and shows each on her face through the stage. What she says is up to
 * the caller, through `onReaction`.
 */
import type { ThreeScene } from '@proj-airi/stage-ui-three'

import type { DesktopPetMotionState, DesktopPetStateChange, DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { PackFace, PackLook } from '../../../shared/lunari/desktop-pet-pack'
import type { Reaction, ReactionTrigger } from './reactions'

import { createReactionChooser, withLineFace } from './reactions'

type Stage = InstanceType<typeof ThreeScene>

/** How long the model's own clip for the emotion may hold her after she stands again. */
const AFTER_MOTION_MS = 4_000
/** In a preview, how long the face she has while held shows before the one she has once she stands. */
const PREVIEW_HELD_MS = 1_500

/** What the line said brings into the reaction. */
export interface SaidLine {
  face?: PackFace
  motion?: string
}

/** The body motions of the pack, by moment. */
export interface ReactionMotions {
  /** Holds the motion of the grab line, else the pack's. */
  hang: (lineMotion?: string) => void
  /** Holds the motion of the throw line, else the pack's. */
  fall: (lineMotion?: string) => void
  /** Plays the motion of the landing line, else the pack's; false when none plays. */
  land: (lineMotion?: string) => boolean
  rest: () => void
}

export interface PetReactionsOptions {
  stage: () => Stage | undefined
  /** Says the line of a reaction; returns what of that line shows on her, if it said one. */
  onReaction?: (reaction: Reaction) => SaidLine | void
  motions?: ReactionMotions
  /** How long each trigger keeps quiet after it spoke, from the scenario pack. */
  cooldownOf?: (trigger: Reaction['trigger']) => number
  /** How she looks in each trigger, from the scenario pack. */
  lookOf: (trigger: ReactionTrigger) => PackLook
}

export function usePetReactions(options: PetReactionsOptions) {
  const chooser = createReactionChooser(Math.random, options.cooldownOf)
  // The emotion held now, released when she stands again.
  let held: string | undefined
  // The grab whose `after` look shows when she stands again, unless a landing showed its own.
  let grab: ReactionTrigger | undefined
  let lastGrab: ReactionTrigger | undefined
  let landed = false
  /** What she does once she stands, held back while a hard landing bounces her up. */
  let afterBounce: { look?: PackLook, motion?: string } | undefined
  let startleTimer: ReturnType<typeof setTimeout> | undefined
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let motionTimer: ReturnType<typeof setTimeout> | undefined

  function variantOf(stage: Stage, face: PackFace) {
    const has = stage.expressionVariants[face.emotion] ?? []
    const usable = face.variants?.filter(variant => has.includes(variant)) ?? []
    return usable[Math.floor(Math.random() * usable.length)]
  }

  function hold(face: PackFace | undefined) {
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
    clearTimeout(previewTimer)
    previewTimer = undefined
    if (held)
      options.stage()?.releaseExpression(held, 0)
    held = undefined
  }

  /** The look once she stands. `bodyMoves` says a motion of the pack plays already, so the model's own clip waits. */
  function showAfter(look: PackLook | undefined, bodyMoves = false) {
    letGo()
    const stage = options.stage()
    const after = look?.after
    if (!stage || !after || !stage.supportsExpression(after.emotion))
      return
    // The stage shows it for a few seconds, then her resting face again.
    stage.setExpression(after.emotion, 1, variantOf(stage, after))
    if (!after.motion || bodyMoves)
      return
    const motion = stage.playEmotionMotion(after.emotion)
    clearTimeout(motionTimer)
    // A looping clip stays held under the tag of the stage until someone lets it go.
    if (motion?.held)
      motionTimer = setTimeout(() => options.stage()?.releaseMotion('emotion'), AFTER_MOTION_MS)
  }

  /** Tells the caller of a reaction; the line it says may bring a face of its own into the look. */
  function emit(reaction: Reaction | undefined): { reaction: Reaction, look: PackLook, motion?: string } | undefined {
    if (!reaction)
      return undefined
    const said = options.onReaction?.(reaction) ?? undefined
    return { reaction, look: withLineFace(options.lookOf(reaction.trigger), reaction.trigger, said?.face), motion: said?.motion }
  }

  /** She stands on the floor: her motion, then the look she has once she stands. */
  function stand(look: PackLook | undefined, motion: string | undefined) {
    const bodyMoves = options.motions?.land(motion) ?? false
    if (look)
      showAfter(look, bodyMoves)
  }

  /**
   * She was grabbed by a zone: a drag has started.
   *
   * @param zone - The part of her that is held.
   * @param again - The same hold lifts her once more after it set her down: she reacted to it already.
   */
  function onGrab(zone: DesktopPetZone, again = false) {
    letGo()
    landed = false
    afterBounce = undefined
    if (again) {
      options.motions?.hang()
      grab = lastGrab
      if (grab)
        hold(options.lookOf(grab).held)
      return
    }
    lastGrab = undefined
    const emitted = emit(chooser.react({ kind: 'grab', zone }, performance.now()))
    options.motions?.hang(emitted?.motion)
    if (!emitted)
      return
    grab = lastGrab = emitted.reaction.trigger
    const { look } = emitted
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
      // She says her line as she hits the floor; a hard landing bounces her up, so she stands only as she comes down.
      const emitted = emit(chooser.react({ kind: 'landing', hurt: change.hurt === true }, now))
      if (emitted)
        landed = true
      if (change.landing === 'hard')
        afterBounce = { look: emitted?.look, motion: emitted?.motion }
      else
        stand(emitted?.look, emitted?.motion)
      return
    }
    if (change.state === 'falling' && change.touchdown) {
      const after = afterBounce
      afterBounce = undefined
      if (after)
        stand(after.look, after.motion)
      return
    }
    if (change.state === 'falling' && previous !== 'grabbed')
      options.motions?.fall()
    if (change.state === 'falling' && previous === 'grabbed') {
      const emitted = emit(chooser.react({ kind: 'release', thrown: change.thrown === true }, now))
      options.motions?.fall(emitted?.motion)
      if (emitted) {
        letGo()
        hold(emitted.look.held)
      }
      return
    }
    if (change.state === 'idle' && previous !== 'idle') {
      if (afterBounce) {
        const after = afterBounce
        afterBounce = undefined
        stand(after.look, after.motion)
      }
      options.motions?.rest()
      // Gravity off lets her stand where she was let go: that is a release too.
      if (previous === 'grabbed')
        chooser.react({ kind: 'release', thrown: false }, now)
      if (!landed)
        showAfter(grab ? options.lookOf(grab) : undefined)
      grab = undefined
      landed = false
    }
  }

  /**
   * Plays a look from start to end while she stands, for the editor: the startle, the face she has while held, then the
   * one she has once she stands again, with the motion of a landing line if it has one. A grab cuts it short.
   *
   * @param look - The look to play.
   * @param lineMotion - The motion of a landing line, played once she stands.
   * @param bodyMoves - A motion of the line plays already, as the editor holds the one of a grab or throw line, so the
   * model's own clip for the emotion waits.
   */
  function perform(look: PackLook, lineMotion?: string, bodyMoves = false) {
    letGo()
    const steps: { face: PackFace | undefined, ms: number }[] = [
      ...(look.startle ? [{ face: look.startle, ms: look.startle.ms }] : []),
      ...(look.held ? [{ face: look.held, ms: PREVIEW_HELD_MS }] : []),
    ]
    const next = (index: number) => {
      const step = steps[index]
      if (!step) {
        previewTimer = undefined
        showAfter(look, lineMotion ? options.motions?.land(lineMotion) : bodyMoves)
        return
      }
      hold(step.face)
      previewTimer = setTimeout(next, step.ms, index + 1)
    }
    next(0)
  }

  function dispose() {
    letGo()
    clearTimeout(motionTimer)
  }

  return { onGrab, onStateChanged, perform, dispose }
}
