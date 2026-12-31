/**
 * Walks her along the floor: the main process moves the window, and here she turns to the side she goes to, with her
 * face kept a little to the viewer, and moves her legs at the speed of the window.
 *
 * Her walk is made once for each model, out of how she stands, see `walk-gait.ts`.
 */
import type { ThreeScene } from '@proj-airi/stage-ui-three'
import type { Object3D } from 'three'

import type { DesktopPetStateChange } from '../../../shared/lunari/desktop-pet'
import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'
import type { WalkGait } from './walk-gait'

import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { Quaternion, Vector3 } from 'three'

import { desktopPetStopWalk, desktopPetWalk } from '../../../shared/lunari/desktop-pet'
import { createWalkGait } from './walk-gait'

type Stage = InstanceType<typeof ThreeScene>

export const WALK_RULES = {
  /** How far she goes on a short walk, in meters of the model. The main process also sends her farther, as it knows the room. */
  shortest: 1,
  longest: 4,
  /** How long her legs take to begin and to stop, and she to turn, in seconds. */
  eases: 0.8,
  /** Another motion that takes her legs has them after this long, in seconds, and she stands by then. */
  givesWayIn: 0.35,
  /** Caught by a hand, she stops walking this fast, in seconds. */
  caughtIn: 0.25,
  /** How far she turns to the side, in radians, and how much of that her head turns back to the viewer. */
  turn: 75 * Math.PI / 180,
  looksBack: 0.3,
  /** She has to stand in her resting motion for so long before her stance is taken for the walk, in seconds. */
  calmFor: 1.5,
} as const

const CLIP = 'lunari-built-in:walk'
const TAG = 'lunari-walk'
const UP = new Vector3(0, 1, 0)

export interface PetWalkOptions {
  stage: () => Stage | undefined
  /** How many pixels of the window one meter of the model takes. */
  pixelsPerMeter: () => number | undefined
}

export function usePetWalk(options: PetWalkOptions) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const invokeWalk = useElectronEventaInvoke(desktopPetWalk)
  const invokeStop = useElectronEventaInvoke(desktopPetStopWalk)

  let model: VRM | undefined
  let gait: WalkGait | undefined
  /** The model has no walk, as it lacks the bones for it. */
  let cannot = false
  let calm = 0

  /** The side she walks to now, 1 for right, or 0; and how far she is turned to it, -1 to 1. */
  let way = 0
  let turned = 0
  /** The main process moves the window for a walk, also while she slows down. */
  let moves = false
  let gaveWay = false
  let written: { node: Object3D, before: Quaternion, after: Quaternion }[] = []

  function letGo(fade: number) {
    const stage = options.stage()
    // The clip leaves with the fade it was added with.
    if (stage && gait)
      stage.addMotionClip(CLIP, gait.clip, { loop: true, fade })
    stage?.releaseMotion(TAG)
    way = 0
  }

  /** Makes her walk out of the pose she rests in. */
  function makeGait(vrm: VRM) {
    const stance = new Map<StageVrmBoneName, Quaternion>()
    for (const name of Object.keys(vrm.humanoid?.normalizedHumanBones ?? {}) as StageVrmBoneName[]) {
      const node = vrm.humanoid?.getNormalizedBoneNode(name)
      if (node)
        stance.set(name, node.quaternion.clone())
    }
    gait = createWalkGait(vrm, stance)
    cannot = !gait
    log.log(gait ? `she can walk, at ${gait.speed.toFixed(2)} m/s` : 'the model lacks the bones for a walk')
  }

  /** Undoes the turn of her head, where no animation wrote it since. Call it before anything else reads her pose. */
  function restore() {
    for (const { node, before, after } of written) {
      if (node.quaternion.equals(after))
        node.quaternion.copy(before)
    }
    written = []
  }

  /**
   * Runs one frame, with her pose as the animation has it.
   *
   * @param vrm - The model.
   * @param stands - Whether nothing holds or moves her, and no pose lies over the animation.
   * @param dt - Since the last frame, in seconds.
   */
  function onFrame(vrm: VRM, stands: boolean, dt: number) {
    if (vrm !== model) {
      if (moves)
        giveWay()
      model = vrm
      gait = undefined
      cannot = false
      calm = 0
      way = 0
      turned = 0
    }
    const stage = options.stage()
    if (!gait && !cannot) {
      calm = stands && stage?.motionMode === 'base' ? calm + dt : 0
      if (calm >= WALK_RULES.calmFor)
        makeGait(vrm)
    }
    // Another motion took her legs, as when she thinks of a reply: the window must not go on without them.
    if (moves && !gaveWay && (way ? stage?.currentMotion !== CLIP : stage?.motionMode === 'hold'))
      giveWay()
    const step = dt / WALK_RULES.eases
    turned += Math.min(step, Math.max(-step, way - turned))
  }

  /** Turns her head back to the viewer. Call it once the pose of the frame is done. */
  function lookBack(vrm: VRM) {
    const turn = turnNow()
    if (!turn)
      return
    for (const name of ['neck', 'head'] as const) {
      const node = vrm.humanoid?.getNormalizedBoneNode(name)
      if (!node)
        continue
      const before = node.quaternion.clone()
      node.quaternion.premultiply(new Quaternion().setFromAxisAngle(UP, -turn * WALK_RULES.looksBack / 2))
      written.push({ node, before, after: node.quaternion.clone() })
    }
  }

  function turnNow() {
    const share = Math.abs(turned)
    return Math.sign(turned) * share * share * (3 - 2 * share) * WALK_RULES.turn
  }

  /** Sends her for a walk. @returns Whether she goes. */
  async function start(): Promise<boolean> {
    const pixels = options.pixelsPerMeter()
    // A page that is not drawn would leave her standing still while the window moves.
    if (!gait || !pixels || way || document.visibilityState !== 'visible' || options.stage()?.motionMode === 'hold')
      return false
    const { shortest, longest, eases } = WALK_RULES
    return invokeWalk({ speed: gait.speed * pixels, shortest: shortest * pixels, longest: longest * pixels, eases })
      .catch((error) => {
        log.withError(error).warn('could not send her for a walk')
        return false
      })
  }

  function stop(within?: number) {
    if (moves)
      void invokeStop({ within }).catch(error => log.withError(error).warn('could not stop her walk'))
  }

  function giveWay() {
    gaveWay = true
    stop(WALK_RULES.givesWayIn)
  }

  /** Ends the motion of a walk, as the module goes off. */
  function dispose() {
    if (way)
      letGo(WALK_RULES.caughtIn)
    turned = 0
  }

  /** The main process changed what moves her. */
  function onStateChanged({ state, walk }: DesktopPetStateChange) {
    moves = state === 'walking'
    if (state === 'walking' && walk && !walk.stops) {
      const { eases } = WALK_RULES
      way = walk.way
      gaveWay = false
      if (gait)
        options.stage()?.addMotionClip(CLIP, gait.clip, { loop: true, fade: eases })
      options.stage()?.holdMotion([CLIP], TAG, eases)
      return
    }
    if (way)
      letGo(state === 'walking' ? WALK_RULES.eases : WALK_RULES.caughtIn)
    // The hand turns her from here on.
    if (state === 'grabbed')
      turned = 0
  }

  return {
    restore,
    onFrame,
    lookBack,
    start,
    stop: () => stop(),
    dispose,
    onStateChanged,
    /** How far she is turned to a side, in radians: positive to the right of the screen. */
    get turn() {
      return turnNow()
    },
    /** Whether the motion of a walk shows on her, also as it goes. */
    get shows() {
      return way !== 0 || turned !== 0
    },
  }
}

export type PetWalk = ReturnType<typeof usePetWalk>
