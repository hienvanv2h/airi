/**
 * Reads what the author of a VRM allows, from the start of the file: the model itself is never parsed. VRM 0 and 1 name
 * these things differently, so both are brought to one shape. What a file does not say stays undefined.
 */

export interface VrmLicense {
  title?: string
  authors: string[]
  copyright?: string
  /** Works of others in the model, as its author names them. */
  thirdParty?: string
  /** `private` allows changes, but not passing on the changed model. */
  modification?: 'no' | 'private' | 'yes'
  redistribution?: 'no' | 'yes'
  /** `personal` allows a person to earn with it, but no company. */
  commercial?: 'no' | 'personal' | 'yes'
  credit?: 'no' | 'yes'
  /** The name of a common license, such as `CC BY 4.0`. */
  name?: string
  /** Always a web address. */
  url?: string
}

const GLB_MAGIC = 0x46546C67
const JSON_CHUNK = 0x4E4F534A
/** The header of the file, then the length and type of its first chunk. */
const GLB_START_BYTES = 20

type Fields = Record<string, unknown>

function fieldsOf(value: unknown): Fields | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Fields : undefined
}

function textOf(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function webUrlOf(value: unknown) {
  const text = textOf(value)
  return text && URL.canParse(text) && /^https?:$/.test(new URL(text).protocol) ? text : undefined
}

function choiceOf<T extends string>(value: unknown, choices: Record<string, T>): T | undefined {
  return typeof value === 'string' && Object.hasOwn(choices, value) ? choices[value] : undefined
}

/** A field that VRM 1 leaves out has the strictest value. */
function fromVrm1(meta: Fields): VrmLicense {
  return {
    title: textOf(meta.name),
    authors: Array.isArray(meta.authors) ? meta.authors.flatMap(author => textOf(author) ?? []) : [],
    copyright: textOf(meta.copyrightInformation),
    thirdParty: textOf(meta.thirdPartyLicenses),
    modification: choiceOf(meta.modification ?? 'prohibited', { prohibited: 'no', allowModification: 'private', allowModificationRedistribution: 'yes' }),
    redistribution: meta.allowRedistribution === true ? 'yes' : 'no',
    commercial: choiceOf(meta.commercialUsage ?? 'personalNonProfit', { personalNonProfit: 'no', personalProfit: 'personal', corporation: 'yes' }),
    credit: choiceOf(meta.creditNotation ?? 'required', { required: 'yes', unnecessary: 'no' }),
    url: webUrlOf(meta.otherLicenseUrl) ?? webUrlOf(meta.licenseUrl),
  }
}

/** The terms VRoid Hub writes into the address of the license, the only place a VRM 0 of VRoid has them. */
function fromVroidUrl(url: string | undefined): Partial<VrmLicense> {
  if (!url || new URL(url).hostname !== 'hub.vroid.com')
    return {}
  const terms = new URL(url).searchParams
  const corporate = terms.get('corporate_commercial_use') === 'allow'
  return {
    modification: choiceOf(terms.get('modification'), { disallow: 'no', allow: 'yes' }),
    redistribution: choiceOf(terms.get('redistribution'), { disallow: 'no', allow: 'yes' }),
    commercial: corporate ? 'yes' : choiceOf(terms.get('personal_commercial_use'), { disallow: 'no', nonprofit: 'no', profit: 'personal' }),
    credit: choiceOf(terms.get('credit'), { necessary: 'yes', unnecessary: 'no' }),
  }
}

function fromVrm0(meta: Fields): VrmLicense {
  const license = textOf(meta.licenseName)
  const url = webUrlOf(meta.otherLicenseUrl) ?? webUrlOf(meta.otherPermissionUrl)
  const result: VrmLicense = {
    title: textOf(meta.title),
    authors: [textOf(meta.author)].flatMap(author => author ?? []),
    commercial: choiceOf(meta.commercialUssageName, { Disallow: 'no', Allow: 'yes' }),
    url,
  }
  if (license === 'Redistribution_Prohibited')
    return { ...result, redistribution: 'no' }
  if (license === 'CC0')
    return { ...result, name: 'CC0', modification: 'yes', redistribution: 'yes', credit: 'no' }
  if (license?.startsWith('CC_')) {
    return {
      ...result,
      name: `${license.replace('_', ' ').replaceAll('_', '-')} 4.0`,
      modification: license.endsWith('_ND') ? 'private' : 'yes',
      redistribution: 'yes',
      commercial: license.includes('_NC') ? 'no' : result.commercial,
      credit: 'yes',
    }
  }
  const terms = Object.entries(fromVroidUrl(url)).filter(([, value]) => value !== undefined)
  return { ...result, ...Object.fromEntries(terms) }
}

/** @returns What the file says of its use; undefined when it is no VRM, or says nothing. */
export async function readVrmLicense(file: Blob): Promise<VrmLicense | undefined> {
  if (file.size < GLB_START_BYTES)
    return undefined
  const start = new DataView(await file.slice(0, GLB_START_BYTES).arrayBuffer())
  if (start.getUint32(0, true) !== GLB_MAGIC || start.getUint32(16, true) !== JSON_CHUNK)
    return undefined
  let gltf: Fields | undefined
  try {
    gltf = fieldsOf(JSON.parse(await file.slice(GLB_START_BYTES, GLB_START_BYTES + start.getUint32(12, true)).text()))
  }
  catch {
    return undefined
  }
  const extensions = fieldsOf(gltf?.extensions)
  const vrm1 = fieldsOf(fieldsOf(extensions?.VRMC_vrm)?.meta)
  if (vrm1)
    return fromVrm1(vrm1)
  const vrm0 = fieldsOf(fieldsOf(extensions?.VRM)?.meta)
  return vrm0 && fromVrm0(vrm0)
}

/** The name a model is saved under: its own, without the characters Windows refuses, and always as `.vrm`. */
export function vrmFileName(name: string) {
  const base = name.replace(/\.vrm$/i, '').replace(/[<>:"/\\|?*]/g, '_').replace(/[. ]+$/, '').trim()
  return `${base || 'model'}.vrm`
}
