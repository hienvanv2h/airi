import type { FloorContact } from './floor-contact'
import type { StageVrmBoneName, StageVrm as VRM } from './vrm-types'

import { Vector3 } from 'three'

import { carryTurns } from './carry-pose'

/** The edge of the window crosses her this far under her hip joints, as a part of their height as she stands. */
const UNDER_HIPS = 0.09

/** How she sits, in meters of the model over her soles. */
export interface SeatMeasure {
  /** The line of her that lies on the edge. */
  height: number
  /** Her hips are so much lower than when she stands. */
  lowered: number
}

/**
 * Measures how high she sits over her soles, by putting her in the pose for a moment. Her legs hang over the edge, so
 * the length of them says how much of the window is under it.
 */
export function measureSeat(vrm: VRM, contact: FloorContact): SeatMeasure | undefined {
  const node = (name: StageVrmBoneName) => vrm.humanoid?.getNormalizedBoneNode(name) ?? undefined
  const hips = node('hips')
  const [left, right] = [node('leftUpperLeg'), node('rightUpperLeg')]
  if (!hips?.parent || !left || !right)
    return undefined
  const turns = carryTurns('perched', node, left.position.x < right.position.x ? -1 : 1)
  const kept = [...turns.keys()].map(name => ({ bone: node(name)!, turn: node(name)!.quaternion.clone() }))
  const place = hips.position.clone()
  const rest = vrm.humanoid?.normalizedRestPose?.hips?.position
  if (rest)
    hips.position.fromArray(rest)
  const stands = hips.position.y
  for (const [name, { turn }] of turns)
    node(name)!.quaternion.copy(turn)
  hips.updateWorldMatrix(true, true)
  contact.apply({ from: 'perched', to: 'perched', way: 0 }, 1, 0)
  const scale = vrm.scene.getWorldScale(new Vector3()).y || 1
  const sits = (hips.getWorldPosition(new Vector3()).y - vrm.scene.getWorldPosition(new Vector3()).y) / scale

  contact.restore()
  hips.position.copy(place)
  for (const { bone, turn } of kept)
    bone.quaternion.copy(turn)
  hips.updateWorldMatrix(true, true)
  return { height: sits - UNDER_HIPS * stands, lowered: stands - sits }
}
