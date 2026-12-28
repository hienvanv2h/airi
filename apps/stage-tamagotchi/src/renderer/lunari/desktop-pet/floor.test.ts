import type { StageVrm } from './vrm-types'

import { Bone, BoxGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, Object3D, Skeleton, SkinnedMesh, Uint16BufferAttribute } from 'three'
import { describe, expect, it } from 'vitest'

import { measureFloor } from './floor'

/** A leg of one box, 10 cm wide and 1 m long, that hangs from the hips. */
function model() {
  const scene = new Group()
  const raw = new Bone()
  raw.position.y = 1
  const geometry = new BoxGeometry(0.1, 1, 0.1).translate(0, 0.5, 0)
  const count = geometry.attributes.position.count
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(new Uint16Array(count * 4), 4))
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(new Float32Array(count * 4).map((_, i) => i % 4 ? 0 : 1), 4))
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
  mesh.add(raw)
  scene.add(mesh)
  scene.updateMatrixWorld(true)
  mesh.bind(new Skeleton([raw]))
  const normalized = new Object3D()
  normalized.position.y = 1
  scene.add(normalized)
  const humanoid = {
    getRawBoneNode: (name: string) => name === 'hips' ? raw : null,
    getNormalizedBoneNode: (name: string) => name === 'hips' ? normalized : null,
  }
  return { normalized, scene, vrm: { scene, humanoid } as unknown as StageVrm }
}

describe('measureFloor', () => {
  it('finds her lowest point in any pose, wherever the stage puts her', () => {
    const { normalized, scene, vrm } = model()
    const floor = measureFloor(vrm)
    scene.updateMatrixWorld(true)
    expect(floor.lowest()).toBeCloseTo(0)

    normalized.rotation.z = Math.PI / 2
    scene.position.y = 3
    scene.updateMatrixWorld(true)
    expect(floor.lowest()).toBeCloseTo(0.95)

    normalized.position.y = 0
    scene.updateMatrixWorld(true)
    expect(floor.lowest()).toBeCloseTo(-0.05)
  })

  it('measures the bust from the chest that turns it, not from its own bone', () => {
    const scene = new Group()
    const chest = new Bone()
    chest.position.y = 1
    const bust = new Bone()
    bust.name = 'J_Sec_L_Bust1'
    bust.position.z = 0.1
    chest.add(bust)
    // Up to 15 cm before the chest.
    const geometry = new BoxGeometry(0.1, 0.1, 0.1).translate(0, 1, 0.1)
    const count = geometry.attributes.position.count
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(Uint16Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : 1), 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : 1), 4))
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial())
    mesh.add(chest)
    scene.add(mesh)
    scene.updateMatrixWorld(true)
    mesh.bind(new Skeleton([chest, bust]))
    const normalized = new Object3D()
    normalized.position.y = 1
    normalized.rotation.x = Math.PI / 2
    scene.add(normalized)
    scene.updateMatrixWorld(true)
    const humanoid = {
      getRawBoneNode: (name: string) => name === 'chest' ? chest : null,
      getNormalizedBoneNode: (name: string) => name === 'chest' ? normalized : null,
    }
    expect(measureFloor({ scene, humanoid } as unknown as StageVrm).lowest(['chest'])).toBeCloseTo(0.85)
  })
})
