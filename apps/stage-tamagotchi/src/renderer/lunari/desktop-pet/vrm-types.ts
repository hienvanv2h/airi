import type { ThreeScene } from '@proj-airi/stage-ui-three'

// NOTICE:
// The app does not depend on `@pixiv/three-vrm`, and adding it would change an upstream `package.json`. The VRM types
// come from the frame hook of the scene instead, which hands lunari the same object.
type FrameHook = NonNullable<Parameters<InstanceType<typeof ThreeScene>['setVrmFrameHook']>[0]>

/** The VRM that the stage renders. */
export type StageVrm = Parameters<FrameHook>[0]

/** A humanoid bone name, such as `leftUpperArm`. */
export type StageVrmBoneName = Parameters<NonNullable<StageVrm['humanoid']>['getNormalizedBoneNode']>[0]
