/**
 * Gives a model's skirt real cloth instead of its spring bones, in any pose (see `solver.ts`).
 *
 * Spring bones of VRM collide only at the ends of the bones, one chain at a time, and the bones of this skirt lie up
 * to 4 cm inside its cloth. Between them thighs and hands go straight through: in 29 % of the frames of the motion
 * library a leg did, measured with `vroid-stuffs\scripts\qa\skirt-sim\lab.mjs` on 2026-12-25, and in 3 % with this.
 */
import type { Plane, Vector3 } from 'three'

import type { StageVrm } from '../vrm-types'

import { createArmClearance } from './arms'
import { readSkirtRig } from './rig'
import { createSkirtCloth } from './solver'
import { measureBody } from './surface'

/** The models seen so far, with the cloth of those that have a skirt. */
const known = new WeakMap<StageVrm, ReturnType<typeof createSkirtCloth> | undefined>()

/**
 * Takes over the skirt of a model, once. A model without a skirt on its hips is left alone, and other apps still get
 * the spring bones of the file.
 *
 * NOTICE: the cloth must move after everything that poses the body, and the stage has no hook there. The spring bones
 * are the last step of its frame, so the cloth goes right behind them, on the manager of this one model.
 *
 * @param vrm - The model.
 * @param groundOf - The floor in the world while she is down on it, so that the skirt lies on it too.
 * @param lapOf - How much she sits with her legs down before her, 0 to 1, so that the skirt falls on her lap.
 * @returns Whether the skirt is cloth now.
 */
export function attachSkirtCloth(vrm: StageVrm, groundOf?: () => Plane | undefined, lapOf?: () => number): boolean {
  if (known.has(vrm))
    return false
  known.set(vrm, undefined)
  const manager = vrm.springBoneManager
  if (!manager)
    return false

  // The skirt is measured as it is sewn, on the body at rest, while she may already move.
  const pose = vrm.humanoid.getRawPose()
  vrm.humanoid.resetRawPose()
  vrm.scene.updateMatrixWorld(true)
  const rig = readSkirtRig(vrm)
  const body = rig && measureBody(vrm, rig)
  vrm.humanoid.setRawPose(pose)
  vrm.scene.updateMatrixWorld(true)
  if (!rig || !body)
    return false
  const arms = createArmClearance(vrm, rig, body)
  const cloth = createSkirtCloth(rig, body, groundOf, lapOf)
  known.set(vrm, cloth)

  for (const joint of rig.joints)
    manager.deleteJoint(joint)
  const updateSprings = manager.update.bind(manager)
  manager.update = (delta) => {
    // The arms go first: sleeves, hair and skirt follow where they end up.
    arms.update(delta)
    updateSprings(delta)
    cloth.update(delta)
  }
  return true
}

/** How high her skirt lies at a place, in the world, see `topAt` in `solver.ts`; nothing where it does not reach. */
export function skirtTop(vrm: StageVrm, point: Vector3, within: number): number | undefined {
  return known.get(vrm)?.topAt(point, within)
}

/** How high her legs are at a place, in the world, see `legsAt` in `solver.ts`; nothing beside them. */
export function legsTop(vrm: StageVrm, point: Vector3): number | undefined {
  return known.get(vrm)?.legsAt(point)
}
