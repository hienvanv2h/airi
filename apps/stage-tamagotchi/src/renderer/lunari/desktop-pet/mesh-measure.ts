import type { Mesh } from 'three'

import type { StageVrm as VRM } from './vrm-types'

import { Vector3 } from 'three'

/** Whether a mesh is part of how the model looks, not a hitbox of upstream or lunari. */
function drawsModel(mesh: Mesh) {
  return mesh.isMesh
    && mesh.visible
    && !mesh.name.startsWith('lunari_')
    && !mesh.name.startsWith('vrm_interaction_')
    && mesh.geometry.attributes.position !== undefined
}

/**
 * Calls `visit` with every vertex of the model where it is drawn now, in world space: skinned by the current pose and
 * moved by the morphs. The vector is reused between calls.
 *
 * It reads every vertex, so it runs once per model, not per frame. The bounding boxes of the geometry would be cheaper,
 * but they hold the bind pose, which puts the hair and the shoes a few centimeters from where they are drawn.
 */
export function forEachDrawnVertex(vrm: VRM, visit: (vertex: Vector3) => void) {
  const vertex = new Vector3()
  vrm.scene.updateMatrixWorld(true)
  vrm.scene.traverse((node) => {
    const mesh = node as Mesh
    if (!drawsModel(mesh))
      return
    const count = mesh.geometry.attributes.position.count
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, vertex)
      vertex.applyMatrix4(mesh.matrixWorld)
      visit(vertex)
    }
  })
}
