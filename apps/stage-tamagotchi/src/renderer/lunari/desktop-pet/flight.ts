/**
 * How she flies after a throw: head first along the way she goes, turned a little to the viewer, and back on her feet
 * in time for the floor.
 *
 * The main process says how fast she goes. Here that becomes a lean on the screen and a turn to a side, which
 * `use-pet-sway.ts` gives to her hips, and `hang-pose.ts` lays the pose over the fall.
 */
import type { DesktopPetFlight } from '../../../shared/lunari/desktop-pet'

import { createSpring } from './sway'

const DEG = Math.PI / 180

export const FLIGHT_RULES = {
  /**
   * She leans as if she always went up at least this fast, in DIP/s. So at the top of a throw straight up she stays
   * upright rather than fall over, and a level flight has her head a little high.
   */
  lift: 350,
  /** Going down she dips her head by so much more, in full from this speed on. */
  dive: 28 * DEG,
  diveSpeed: 1300,
  /** How far she is turned to the side she flies to, and from what speed across in full: straight up she faces the viewer. */
  turn: 50 * DEG,
  turnSpeed: 700,
  /** She gets back on her feet while the floor is between so far and so near, in seconds. */
  rights: [0.46, 0.18],
  /** The pose of the flight leaves below this share. */
  poseFrom: 0.4,
  /** She curls up as she hits an edge, and stretches again in about so long, in seconds. */
  curl: 0.16,
  /**
   * How hard the air blows her hair, against the pull of a strand back to its shape, and from what speed in full. Under
   * 1, or it would stand on end over her head as she comes down on her feet.
   */
  wind: 0.7,
  windSpeed: 700,
  frequency: 9,
  damping: 0.85,
} as const

function smooth(value: number) {
  const way = Math.min(1, Math.max(0, value))
  return way * way * (3 - 2 * way)
}

/** The lean and the turn that go with a speed, in radians: positive when her head is to the right of the screen. */
export function flightAim({ vx, vy, floorIn }: DesktopPetFlight) {
  const rules = FLIGHT_RULES
  const share = smooth((floorIn - rules.rights[1]) / (rules.rights[0] - rules.rights[1]))
  const across = Math.atan2(vx, Math.max(-vy, rules.lift))
  const dive = rules.dive * smooth(vy / rules.diveSpeed) * across / (Math.PI / 2)
  return { share, lean: (across + dive) * share, turn: rules.turn * Math.tanh(vx / rules.turnSpeed) * share }
}

export function createFlight() {
  const lean = createSpring(FLIGHT_RULES.frequency, FLIGHT_RULES.damping)
  const turn = createSpring(FLIGHT_RULES.frequency, FLIGHT_RULES.damping)
  let speed: DesktopPetFlight | undefined
  let leaning = 0
  let turned = 0
  let curl = 0
  let share = 0

  return {
    /** Her speed now. `hit` counts once, however many frames show it. */
    fly(next: DesktopPetFlight) {
      speed = next
      if (next.hit)
        curl = 1
    },
    /** She is on the floor, or in a hand. */
    end() {
      speed = undefined
      curl = share = 0
    },
    /** Starts from how far she leans and is turned already, in radians. */
    start(fromLean: number, fromTurn: number) {
      leaning = fromLean
      turned = fromTurn
      lean.reset(fromLean)
      turn.reset(fromTurn)
    },
    /** Runs one frame. */
    step(dt: number) {
      if (!speed)
        return
      const aim = flightAim(speed)
      share = aim.share
      leaning = lean.step(aim.lean, dt)
      turned = turn.step(aim.turn, dt)
      curl *= Math.exp(-dt / FLIGHT_RULES.curl)
    },
    get flies() {
      return speed !== undefined
    },
    /** Whether the pose of the flight shows, rather than the fall. */
    get poses() {
      return speed !== undefined && share > FLIGHT_RULES.poseFrom
    },
    /** In radians, positive to the right of the screen. */
    get lean() {
      return leaning
    },
    get turn() {
      return turned
    },
    /** How far she is curled up, 0 to 1. */
    get curl() {
      return curl
    },
    /** Where the air blows her hair: across the screen to the right, and up it. */
    get wind() {
      const fast = speed ? Math.hypot(speed.vx, speed.vy) : 0
      const blows = FLIGHT_RULES.wind * smooth(fast / FLIGHT_RULES.windSpeed) / Math.max(1, fast)
      return speed ? { x: -speed.vx * blows, y: speed.vy * blows } : { x: 0, y: 0 }
    },
  }
}

export type Flight = ReturnType<typeof createFlight>
