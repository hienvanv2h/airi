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

/** What a landing shows on her. */
interface Landing {
  look?: PackLook
  /** The motion of the line she said. */
  motion?: string
  /** The throw slammed her. */
  hurt?: boolean
}

/** The body motions of the pack, by moment. */
export interface ReactionMotions {
  /** Holds the motion of the grab line, else the pack's. */
  hang: (lineMotion?: string) => void
  /** Holds the motion of the throw line, else the pack's. */
  fall: (lineMotion?: string) => void
  /** Plays the motion of the landing line; false when it has none. */
  landLine: (lineMotion?: string) => boolean
  /** Plays the landing of the pack, else the built-in one; returns how long, in ms, a clip after it has to wait. */
  land: () => number
  /** She fell flat after a throw that hurt: how long, in ms, until she stands again; 0 when she landed on her feet. */
  getsUpIn?: () => number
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
  /** Whether the scenario pack gives a situation a look of its own. */
  hasLook?: (trigger: ReactionTrigger) => boolean
}

export function usePetReactions(options: PetReactionsOptions) {
  const chooser = createReactionChooser(Math.random, options.cooldownOf)
  // The emotion held now, released when she stands again.
  let held: string | undefined
  // The grab whose `after` look shows when she stands again, unless a landing showed its own.
  let grab: ReactionTrigger | undefined
  let lastGrab: ReactionTrigger | undefined
  let landed = false
  /** When the landing under way is over, so the clip of a look may follow it. */
  let clipAt = 0
  /** What she does once she stands, held back while a hard landing bounces her up. */
  let afterBounce: Landing | undefined
  let startleTimer: ReturnType<typeof setTimeout> | undefined
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let motionTimer: ReturnType<typeof setTimeout> | undefined
  let clipTimer: ReturnType<typeof setTimeout> | undefined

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
    clearTimeout(clipTimer)
    clipTimer = undefined
    if (held)
      options.stage()?.releaseExpression(held, 0)
    held = undefined
  }

  /** Plays the model's own clip for an emotion. @returns Whether it has one. */
  function playClipOf(emotion: string) {
    const motion = options.stage()?.playEmotionMotion(emotion)
    clearTimeout(motionTimer)
    // A looping clip stays held under the tag of the stage until someone lets it go.
    if (motion?.held)
      motionTimer = setTimeout(() => options.stage()?.releaseMotion('emotion'), AFTER_MOTION_MS)
    return !!motion
  }

  /**
   * The look once she stands.
   *
   * @param look - The look to show.
   * @param bodyMoves - Another motion plays already, in place of the model's own clip for the emotion.
   * @param waitMs - How long that clip waits for the landing; the face shows at once.
   */
  function showAfter(look: PackLook | undefined, bodyMoves = false, waitMs = 0) {
    letGo()
    const stage = options.stage()
    const after = look?.after
    if (!stage || !after || !stage.supportsExpression(after.emotion))
      return
    // The stage shows it for a few seconds, then her resting face again.
    const variant = variantOf(stage, after)
    stage.setExpression(after.emotion, 1, variant)
    if (!after.motion || bodyMoves)
      return
    if (waitMs <= 0) {
      playClipOf(after.emotion)
      return
    }
    clipTimer = setTimeout(() => {
      // The same face again, so it does not go before the clip that came late.
      if (playClipOf(after.emotion))
        options.stage()?.setExpression(after.emotion, 1, variant)
    }, waitMs)
  }

  /** Tells the caller of a reaction; the line it says may bring a face of its own into the look. */
  function emit(reaction: Reaction | undefined): { reaction: Reaction, look: PackLook, face?: PackFace, motion?: string } | undefined {
    if (!reaction)
      return undefined
    const said = options.onReaction?.(reaction) ?? undefined
    return { reaction, look: withLineFace(options.lookOf(reaction.trigger), reaction.trigger, said?.face), face: said?.face, motion: said?.motion }
  }

  /**
   * Fallen flat, she shows her face at once. Once she stands again she reacts to that: she says a line for it, with its
   * motion, else the one of the landing line, else the clip of her look. Without a face for it she keeps the one she had.
   */
  function getUp({ look, motion }: Landing, waitMs: number) {
    clipAt = performance.now() + waitMs
    showAfter(look, true)
    clipTimer = setTimeout(() => {
      const up = emit(chooser.react({ kind: 'get-up' }, performance.now()))
      const moves = [up?.motion, motion].some(line => line && options.motions?.landLine(line))
      showAfter(up?.face || options.hasLook?.('get-up') ? up?.look : look, moves)
    }, waitMs)
  }

  /**
   * She stands on the floor: the motion of the line, else the landing and then the clip of her look. A throw that hurts
   * goes straight to that clip, as she took the fall and did not land on her feet. Only a throw gives the landing a look;
   * else the one of the grab shows as she comes to rest.
   */
  function stand({ look, motion, hurt }: Landing) {
    const down = hurt ? options.motions?.getsUpIn?.() ?? 0 : 0
    if (down > 0) {
      getUp({ look, motion }, down)
      return
    }
    const lineMoves = options.motions?.landLine(motion) ?? false
    const after = look?.after
    const clipOnly = !lineMoves && hurt && !!after?.motion && !!options.stage()?.supportsExpression(after.emotion) && playClipOf(after.emotion)
    const waitMs = lineMoves || clipOnly ? 0 : options.motions?.land() ?? 0
    clipAt = performance.now() + waitMs
    if (look)
      showAfter(look, lineMoves || clipOnly, waitMs)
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
    clipAt = 0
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
      const landing: Landing = { look: emitted?.look, motion: emitted?.motion, hurt: emitted?.reaction.trigger === 'land-hard' }
      if (change.landing === 'hard')
        afterBounce = landing
      else
        stand(landing)
      return
    }
    if (change.state === 'falling' && change.touchdown) {
      const after = afterBounce
      afterBounce = undefined
      if (after)
        stand(after)
      return
    }
    if (change.state === 'seated') {
      // Put down on a window is a release without a throw. Her face changes, but no clip of it would show, as she sits.
      chooser.react({ kind: 'release', thrown: false }, now)
      options.motions?.rest()
      showAfter(grab ? options.lookOf(grab) : undefined, true)
      grab = undefined
      clipAt = 0
      landed = false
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
        stand(after)
      }
      options.motions?.rest()
      // Gravity off lets her stand where she was let go: that is a release too.
      if (previous === 'grabbed')
        chooser.react({ kind: 'release', thrown: false }, now)
      if (!landed)
        showAfter(grab ? options.lookOf(grab) : undefined, false, clipAt - performance.now())
      grab = undefined
      clipAt = 0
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
        showAfter(look, lineMotion ? options.motions?.landLine(lineMotion) : bodyMoves)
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
