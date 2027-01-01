/**
 * The wLipSync analysis that AIRI used until it moved to Pyoko (upstream, December 2026), kept as it was.
 *
 * Every voice of a scenario pack has a lip sync track beside it, and a track holds what wLipSync heard. Pyoko hears
 * other values, so these tracks still need the vowel driver and the profile they were made with.
 */
export { default as wlipsyncProfile } from './profile.json' with { type: 'json' }
export * from './vowel-driver'
export { createWLipSyncNode } from 'wlipsync'
export type { Profile, WLipSyncAudioNode } from 'wlipsync'
