/**
 * What she reacts with when she is grabbed, thrown or lands, and the face that goes with it. Pure: the caller passes the
 * time and the dice, so the rules are testable.
 */
import type { DesktopPetZone } from '../../../shared/lunari/desktop-pet'
import type { ReactionTrigger } from '../../../shared/lunari/desktop-pet-pack'

/** A situation she reacts to. A scenario pack gives each its lines; the list lives with the packs. */
export type { ReactionTrigger }

export type ReactionEvent
  = | { kind: 'grab', zone: DesktopPetZone }
    | { kind: 'release', thrown: boolean }
    | { kind: 'landing', landing: 'soft' | 'hard' }

export interface Reaction {
  trigger: ReactionTrigger
  /** False while the trigger cools down: the face still changes, but she says nothing new. */
  speak: boolean
}

export const REACTION_RULES = {
  /** This many grabs within the window make her angry for real. */
  spamGrabs: 5,
  spamWindowMs: 20_000,
  /** After a spam, grabs only get the short reaction for this long. */
  angryMs: 5_000,
  /** The count of grabs by the hips starts over after this long without one. */
  hipsResetMs: 60_000,
  /** Each grab by the hips after the first adds this much to the chance that she is angry instead of shy. */
  hipsAngerStep: 0.3,
  /** A trigger says nothing new for this long after it spoke, unless the scenario pack says otherwise. */
  cooldownMs: 1_500,
} as const

export interface ReactionChooser {
  react: (event: ReactionEvent, now: number) => Reaction | undefined
}

/**
 * Remembers the recent grabs and picks the trigger for each event.
 *
 * @param random - Returns a number in [0, 1); the hips draw from it.
 * @param cooldownOf - How long each trigger keeps quiet after it spoke, as the scenario pack sets it.
 */
export function createReactionChooser(
  random: () => number = Math.random,
  cooldownOf: (trigger: ReactionTrigger) => number = () => REACTION_RULES.cooldownMs,
): ReactionChooser {
  let grabTimes: number[] = []
  let angryUntil = Number.NEGATIVE_INFINITY
  let hipsCount = 0
  let lastHipsAt = Number.NEGATIVE_INFINITY
  // Whether the fall under way began with a throw: only then does the landing speak.
  let thrown = false
  const spokenAt = new Map<ReactionTrigger, number>()

  function grabTrigger(zone: DesktopPetZone, now: number): ReactionTrigger {
    grabTimes = [...grabTimes.filter(at => now - at < REACTION_RULES.spamWindowMs), now]
    let hipsTrigger: ReactionTrigger | undefined
    if (zone === 'hips') {
      if (now - lastHipsAt > REACTION_RULES.hipsResetMs)
        hipsCount = 0
      hipsCount += 1
      lastHipsAt = now
      const anger = Math.min(1, (hipsCount - 1) * REACTION_RULES.hipsAngerStep)
      hipsTrigger = random() < anger ? 'grab-hips-angry' : 'grab-hips-shy'
    }
    if (now < angryUntil)
      return 'grab-spam-short'
    if (grabTimes.length >= REACTION_RULES.spamGrabs) {
      angryUntil = now + REACTION_RULES.angryMs
      return 'grab-spam'
    }
    if (hipsTrigger)
      return hipsTrigger
    return zone === 'head' ? 'grab-head' : 'grab-hand'
  }

  function triggerOf(event: ReactionEvent, now: number): ReactionTrigger | undefined {
    switch (event.kind) {
      case 'grab':
        thrown = false
        return grabTrigger(event.zone, now)
      case 'release':
        thrown = event.thrown
        return event.thrown ? 'throw' : undefined
      case 'landing': {
        const afterThrow = thrown
        thrown = false
        if (!afterThrow)
          return undefined
        return event.landing === 'hard' ? 'land-hard' : 'land-soft'
      }
    }
  }

  return {
    react(event, now) {
      const trigger = triggerOf(event, now)
      if (!trigger)
        return undefined
      const last = spokenAt.get(trigger)
      const speak = last === undefined || now - last >= cooldownOf(trigger)
      if (speak)
        spokenAt.set(trigger, now)
      return { trigger, speak }
    },
  }
}

/** A line of a trigger. `weight` makes it more likely; the default is 1. */
export interface ReactionLine {
  text: string
  weight?: number
}

/**
 * Picks a line by weight, never the one said last when there is another.
 *
 * @returns The index of the line, or undefined without lines.
 */
export function pickLine(lines: readonly ReactionLine[], last: number | undefined, random: () => number = Math.random) {
  const candidates = lines
    .map((line, index) => ({ index, weight: Math.max(0, line.weight ?? 1) }))
    .filter(candidate => candidate.weight > 0 && (lines.length < 2 || candidate.index !== last))
  const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0)
  if (total <= 0)
    return undefined
  let roll = random() * total
  for (const candidate of candidates) {
    roll -= candidate.weight
    if (roll < 0)
      return candidate.index
  }
  return candidates.at(-1)?.index
}

/**
 * A face of the model: an emotion, and one of the listed variants that the model has. Without a list, or when the model
 * has none of them, the stage picks among all the variants of the emotion.
 */
export interface ReactionFace {
  emotion: string
  variants?: readonly string[]
}

/** The cheerful faces only: a smug grin after a drag would read as mockery. */
const HAPPY: ReactionFace = { emotion: 'happy', variants: ['happy', 'happy_b', 'laugh'] }
const POUT: ReactionFace = { emotion: 'angry', variants: ['pout'] }
const ANGRY: ReactionFace = { emotion: 'angry', variants: ['angry'] }

/** How a trigger looks. Each part is skipped when the model lacks the emotion. */
export interface ReactionLook {
  /** Shown first for `ms`, then `held`. */
  startle?: ReactionFace & { ms: number }
  /** Kept while she is held or flies. */
  held?: ReactionFace
  /** Shown for a while once she stands again; `motion` also plays the model's own clip for the emotion. */
  after?: ReactionFace & { motion?: boolean }
}

export const REACTION_LOOKS: Record<ReactionTrigger, ReactionLook> = {
  'grab-hand': { startle: { emotion: 'surprised', ms: 1_000 }, held: HAPPY, after: HAPPY },
  'grab-head': { held: POUT, after: POUT },
  'grab-hips-shy': { held: { emotion: 'embarrassed' }, after: { emotion: 'embarrassed', motion: true } },
  'grab-hips-angry': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'grab-spam': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'grab-spam-short': { held: ANGRY, after: { ...ANGRY, motion: true } },
  'throw': { held: { emotion: 'surprised' } },
  'land-soft': { after: { emotion: 'relaxed' } },
  'land-hard': { after: { emotion: 'sad', motion: true } },
}
