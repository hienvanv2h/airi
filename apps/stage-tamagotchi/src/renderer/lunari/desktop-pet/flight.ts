/**
 * How she flies after a throw: head first along the way she goes, turned a little to the viewer. A soft one has her back
 * on her feet in time for the floor. After one that hurts she falls flat on it, on her front or her back, or, coming
 * down nearly straight, on her seat or her knees, and gets up after a moment.
 *
 * Put down on the edge of a window she sits there, turned to a side, by the same turn and the same kind of pose.
 *
 * The main process says how fast she goes. Here that becomes a lean on the screen and a turn to a side, which
 * `use-pet-sway.ts` gives to her hips, and poses from the side, which `hang-pose.ts` lays over the clip.
 */
import type { DesktopPetFlight } from '../../../shared/lunari/desktop-pet'
import type { FallPose, SideMix } from './carry-pose'
import type { SeatMove, SeatMoveKind } from './seat-moves'

import { leaning as leansBy, lengthOf } from './seat-moves'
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
  /** She gets back on her feet, or lies down, while the floor is between so far and so near, in seconds. */
  rights: [0.46, 0.18],
  lies: [0.45, 0.1],
  /** On the floor she is turned all the way to the side, or an arm would go through it. */
  floorTurn: 84 * DEG,
  /** Knocked off a side with the floor nearer than this, in seconds, she has no time to turn round: she lands on her back. */
  backIn: 0.5,
  /** Nearer than this she cannot even turn over: she drops down along the side as if she came straight. */
  dropIn: 0.25,
  /** Going across slower than this she comes down nearly straight: on her seat or on her knees, in turns. */
  straightSpeed: 500,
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
  /** Sitting on a window she is turned this far to a side. */
  seatTurn: 30 * DEG,
  /** How long she takes to sit down, and to leave her seat, in seconds. */
  sitsIn: 0.55,
  leavesIn: 0.2,
} as const

/** On her front, on her back, down on her seat, or down on her knees. */
export type Tumble = 'front' | 'back' | 'seat' | 'knees'

/** A moment of a fall: how far her body leans forward, in degrees, and how much of the turn to the side is left. */
interface TumbleKey {
  at: number
  pose: FallPose
  lean: number
  turn: number
}

/**
 * She lies for a moment, gets on her knees or sits up, rubs what hurts, and stands up. She turns to the viewer while she
 * is still down, so that she gets up towards them. Lean and turn are both across the screen, so she can only turn once
 * her body is up.
 */
export const TUMBLES: Record<Tumble, readonly TumbleKey[]> = {
  front: [
    { at: 0, pose: 'prone', lean: 90, turn: 1 },
    { at: 1.1, pose: 'prone', lean: 90, turn: 1 },
    { at: 1.75, pose: 'onHands', lean: 72, turn: 0.95 },
    { at: 2.4, pose: 'holdsHead', lean: 0, turn: 0.55 },
    { at: 3.5, pose: 'holdsHead', lean: 0, turn: 0.42 },
    { at: 4.15, pose: 'halfKneels', lean: 0, turn: 0.34 },
    { at: 4.95, pose: 'stands', lean: 0, turn: 0 },
  ],
  back: [
    { at: 0, pose: 'supine', lean: -90, turn: 1 },
    { at: 1.1, pose: 'supine', lean: -90, turn: 1 },
    { at: 1.75, pose: 'sits', lean: 0, turn: 1 },
    { at: 2.2, pose: 'folds', lean: 0, turn: 1 },
    { at: 2.65, pose: 'sore', lean: 0, turn: 0.9 },
    { at: 3.2, pose: 'sore', lean: 0, turn: 0.55 },
    { at: 3.8, pose: 'sore', lean: 0, turn: 0.5 },
    { at: 4.5, pose: 'halfKneels', lean: 0, turn: 0.34 },
    { at: 5.3, pose: 'stands', lean: 0, turn: 0 },
  ],
  seat: [
    { at: 0, pose: 'flops', lean: 0, turn: 0.7 },
    { at: 0.4, pose: 'flops', lean: 0, turn: 0.7 },
    { at: 1.15, pose: 'sore', lean: 0, turn: 0.62 },
    { at: 2.4, pose: 'sore', lean: 0, turn: 0.55 },
    { at: 3.1, pose: 'halfKneels', lean: 0, turn: 0.34 },
    { at: 3.9, pose: 'stands', lean: 0, turn: 0 },
  ],
  knees: [
    { at: 0, pose: 'braces', lean: 0, turn: 0.5 },
    { at: 0.6, pose: 'braces', lean: 0, turn: 0.5 },
    { at: 1.2, pose: 'holdsHead', lean: 0, turn: 0.42 },
    { at: 2.5, pose: 'holdsHead', lean: 0, turn: 0.4 },
    { at: 3.15, pose: 'halfKneels', lean: 0, turn: 0.34 },
    { at: 3.95, pose: 'stands', lean: 0, turn: 0 },
  ],
}
/** The pose of a fall leaves over the last part of it, in seconds. */
const TUMBLE_LEAVES = 0.15

function smooth(value: number) {
  const way = Math.min(1, Math.max(0, value))
  return way * way * (3 - 2 * way)
}

/**
 * The lean and the turn that go with a speed, in radians: positive when her head is to the right of the screen.
 *
 * @param flight - How she flies.
 * @param heading - The side she goes to, 1 for right, for a fall straight down as well.
 * @param tumble - How she will fall, if it hurts. On her back, she faces the way she came from.
 */
export function flightAim({ vx, vy, floorIn, hurt }: DesktopPetFlight, heading = Math.sign(vx) || 1, tumble: Tumble = 'front') {
  const rules = FLIGHT_RULES
  const across = Math.atan2(vx, Math.max(-vy, rules.lift))
  const lean = across + rules.dive * smooth(vy / rules.diveSpeed) * across / (Math.PI / 2)
  const faces = tumble === 'back' ? -1 : 1
  const turn = rules.turn * Math.tanh(vx / rules.turnSpeed) * faces
  if (!hurt) {
    const share = smooth((floorIn - rules.rights[1]) / (rules.rights[0] - rules.rights[1]))
    return { share, laid: 0, lean: lean * share, turn: turn * share }
  }
  const [first] = TUMBLES[tumble]
  const laid = smooth((rules.lies[0] - floorIn) / (rules.lies[0] - rules.lies[1]))
  return {
    share: 1,
    laid,
    lean: lean + (first.lean * DEG * heading * faces - lean) * laid,
    turn: turn + (first.turn * rules.floorTurn * heading * faces - turn) * laid,
  }
}

/** `straight` is how she comes down the first time she falls straight; then the two ways take turns. */
export function createFlight(straight: 'seat' | 'knees' = 'seat') {
  const lean = createSpring(FLIGHT_RULES.frequency, FLIGHT_RULES.damping)
  const turn = createSpring(FLIGHT_RULES.frequency, FLIGHT_RULES.damping)
  let speed: DesktopPetFlight | undefined
  /** How long she is on the floor after a fall that hurt, in seconds. */
  let down: number | undefined
  let heading = 1
  let tumble: Tumble = 'front'
  /** How she comes down after she was knocked off a side near the floor. */
  let knocked: Tumble | undefined
  let leaning = 0
  let turned = 0
  let curl = 0
  let share = 0
  let laid = 0
  let mix: SideMix = { from: 'flight', to: 'curled', way: 0 }
  /** The side she is turned to as she sits, 1 for right, and how far she sits, 0 to 1. */
  let sitting: 1 | -1 | undefined
  let seated = 0
  let seat: SideMix = { from: 'perched', to: 'perched', way: 0 }
  let move: SeatMove | undefined

  const keys = () => TUMBLES[tumble]
  const faces = () => tumble === 'back' ? -heading : heading

  function end() {
    speed = undefined
    sitting = undefined
    down = undefined
    curl = share = laid = 0
  }

  function stepDown(dt: number) {
    down! += dt
    const steps = keys()
    const next = steps.findIndex(({ at }) => at > down!)
    if (next < 0) {
      end()
      return
    }
    const [from, to] = [steps[next - 1], steps[next]]
    const way = smooth((down! - from.at) / (to.at - from.at))
    leaning = lean.step((from.lean + (to.lean - from.lean) * way) * DEG * faces(), dt)
    turned = turn.step((from.turn + (to.turn - from.turn) * way) * FLIGHT_RULES.floorTurn * faces(), dt)
    mix = { from: from.pose, to: to.pose, way, mirrored: faces() > 0 }
    share = steps.at(-1)!.at - down! > TUMBLE_LEAVES ? 1 : 0
    laid = 1
  }

  function stepSeat(dt: number) {
    seated = sitting ? Math.min(1, seated + dt / FLIGHT_RULES.sitsIn) : Math.max(0, seated - dt / FLIGHT_RULES.leavesIn)
    if (!sitting)
      return
    leaning = lean.step(0, dt)
    turned = turn.step(FLIGHT_RULES.seatTurn * sitting, dt)
    if (!move)
      return
    move = { ...move, time: move.time + dt }
    if (move.time >= lengthOf(move))
      move = undefined
    const way = leansBy(move)
    seat = { ...seat, to: way > 0 ? 'leansBack' : 'perched', way, move }
  }

  function stepFlight(dt: number) {
    const aim = flightAim(speed!, heading, tumble)
    share = aim.share
    laid = aim.laid
    leaning = lean.step(aim.lean, dt)
    turned = turn.step(aim.turn, dt)
    curl *= Math.exp(-dt / FLIGHT_RULES.curl)
    mix = laid > 0
      ? { from: 'flight', to: keys()[0].pose, way: laid, mirrored: faces() > 0 }
      : { from: 'flight', to: 'curled', way: curl }
  }

  return {
    /** Her speed now. `hit` counts once, however many frames show it. */
    fly(next: DesktopPetFlight) {
      if (!speed) {
        end()
        knocked = undefined
      }
      speed = next
      if (Math.abs(next.vx) > 1)
        heading = Math.sign(next.vx)
      if (next.hit) {
        curl = 1
        knocked = next.hit !== 'side' || next.floorIn >= FLIGHT_RULES.backIn ? undefined : next.floorIn < FLIGHT_RULES.dropIn ? straight : 'back'
      }
      // Once she goes down to the floor it stays as it is, unless she hits an edge.
      if (next.hit || laid === 0)
        tumble = knocked ?? (Math.abs(next.vx) < FLIGHT_RULES.straightSpeed ? straight : 'front')
    },
    /**
     * She is on the floor.
     *
     * @returns How long she takes to get up after a fall that hurt, in ms; 0 when she lands on her feet.
     */
    land() {
      if (down !== undefined)
        return (keys().at(-1)!.at - down) * 1000
      const falls = speed?.hurt === true
      end()
      if (!falls)
        return 0
      down = 0
      share = laid = 1
      mix = { from: keys()[0].pose, to: keys()[0].pose, way: 0, mirrored: faces() > 0 }
      if (tumble === straight)
        straight = straight === 'seat' ? 'knees' : 'seat'
      return keys().at(-1)!.at * 1000
    },
    /** She sits down on an edge, turned to a side: 1 is right. */
    sit(side: 1 | -1) {
      end()
      sitting = side
      move = undefined
      seat = { from: 'perched', to: 'perched', way: 0, mirrored: side > 0 }
    },
    /**
     * She does something while she sits.
     *
     * @param kind - What she does.
     * @param extra - How much longer than usual, see `extraFor`.
     * @returns Whether she does: not before she has sat down, nor in the middle of another move.
     */
    moveOnSeat(kind: SeatMoveKind, extra = 0) {
      if (!sitting || seated < 1 || move)
        return false
      move = { kind, time: 0, extra }
      return true
    },
    /** She is in a hand, or falls off her seat. */
    end,
    /** Starts from how far she leans and is turned already, in radians. */
    start(fromLean: number, fromTurn: number) {
      leaning = fromLean
      turned = fromTurn
      lean.reset(fromLean)
      turn.reset(fromTurn)
    },
    /** Runs one frame. */
    step(dt: number) {
      stepSeat(dt)
      if (speed)
        stepFlight(dt)
      else if (down !== undefined)
        stepDown(dt)
    },
    /** She is in the air after a throw. */
    get flies() {
      return speed !== undefined
    },
    /** She lies on the floor, or is getting up. */
    get isDown() {
      return down !== undefined
    },
    /** She sits on the edge of a window. */
    get isSeated() {
      return sitting !== undefined
    },
    /** How far she sits, 0 to 1, on the way out as well, and the pose she sits in. */
    get seat() {
      return { share: smooth(seated), pose: seat }
    },
    /** The pose from the side she is in, if it shows. */
    get pose() {
      if (sitting)
        return seat
      return (speed || down !== undefined) && share > FLIGHT_RULES.poseFrom ? mix : undefined
    },
    /** How far her lowest point is on the floor, rather than where the pose has it, 0 to 1. */
    get laid() {
      return laid
    },
    /** In radians, positive to the right of the screen. */
    get lean() {
      return leaning
    },
    get turn() {
      return turned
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
