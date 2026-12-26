import { describe, expect, it } from 'vitest'

import { readVrmLicense, vrmFileName } from './vrm-license'

function glb(gltf: unknown) {
  const json = new TextEncoder().encode(JSON.stringify(gltf))
  const start = new DataView(new ArrayBuffer(20))
  start.setUint32(0, 0x46546C67, true)
  start.setUint32(4, 2, true)
  start.setUint32(8, 20 + json.length, true)
  start.setUint32(12, json.length, true)
  start.setUint32(16, 0x4E4F534A, true)
  return new Blob([start.buffer, json])
}
const vrm0 = (meta: object) => readVrmLicense(glb({ extensions: { VRM: { meta } } }))
const vrm1 = (meta: object) => readVrmLicense(glb({ extensions: { VRMC_vrm: { meta } } }))

describe('readVrmLicense', () => {
  it('reads a VRM 1, and takes the strictest value for what it leaves out', async () => {
    expect(await vrm1({ name: 'Luna', authors: ['a', 'b'], licenseUrl: 'https://vrm.dev/licenses/1.0/' })).toMatchObject({
      title: 'Luna',
      authors: ['a', 'b'],
      modification: 'no',
      redistribution: 'no',
      commercial: 'no',
      credit: 'yes',
      url: 'https://vrm.dev/licenses/1.0/',
    })
    expect(await vrm1({ modification: 'allowModification', allowRedistribution: true, commercialUsage: 'personalProfit', creditNotation: 'unnecessary' }))
      .toMatchObject({ modification: 'private', redistribution: 'yes', commercial: 'personal', credit: 'no' })
  })

  it('reads the common licenses of a VRM 0', async () => {
    expect(await vrm0({ author: 'a', licenseName: 'CC_BY_NC_ND', commercialUssageName: 'Allow' }))
      .toMatchObject({ authors: ['a'], name: 'CC BY-NC-ND 4.0', modification: 'private', redistribution: 'yes', commercial: 'no', credit: 'yes' })
    expect(await vrm0({ licenseName: 'CC0', commercialUssageName: 'Allow' })).toMatchObject({ name: 'CC0', modification: 'yes', commercial: 'yes', credit: 'no' })
  })

  it('leaves open what a VRM 0 does not say', async () => {
    const license = await vrm0({ licenseName: 'Redistribution_Prohibited', commercialUssageName: 'Disallow' })
    expect(license).toMatchObject({ redistribution: 'no', commercial: 'no' })
    expect(license?.modification).toBeUndefined()
    expect(license?.credit).toBeUndefined()
  })

  it('reads the terms in a license address of VRoid Hub', async () => {
    const otherLicenseUrl = 'https://hub.vroid.com/license?corporate_commercial_use=disallow&credit=necessary&modification=disallow&personal_commercial_use=profit&redistribution=allow'
    expect(await vrm0({ licenseName: 'Other', commercialUssageName: 'Allow', otherLicenseUrl }))
      .toMatchObject({ modification: 'no', redistribution: 'yes', commercial: 'personal', credit: 'yes' })
  })

  it('takes only a web address for the license', async () => {
    expect((await vrm1({ licenseUrl: 'javascript:alert(1)' }))?.url).toBeUndefined()
    expect((await vrm0({ licenseName: 'Other', otherLicenseUrl: 'see readme' }))?.url).toBeUndefined()
  })

  it('knows nothing of a file that is no VRM', async () => {
    expect(await readVrmLicense(new Blob(['PK']))).toBeUndefined()
    expect(await readVrmLicense(new Blob(['x'.repeat(100)]))).toBeUndefined()
    expect(await readVrmLicense(glb({ asset: {} }))).toBeUndefined()
  })
})

describe('vrmFileName', () => {
  it('keeps the name, and only what Windows takes', () => {
    expect(vrmFileName('Luna_v0_15cs.vrm')).toBe('Luna_v0_15cs.vrm')
    expect(vrmFileName('Luna: v0.15')).toBe('Luna_ v0.15.vrm')
    expect(vrmFileName(' . ')).toBe('model.vrm')
  })
})
