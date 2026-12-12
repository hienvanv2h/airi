import type { PackLine } from '../../../shared/lunari/desktop-pet-pack'

/**
 * The channel between the settings pages of the desktop companion and the window she stands in. Both pages share the
 * origin of the app, so a BroadcastChannel reaches across windows without the main process.
 */
export const PET_CHANNEL = 'lunari-desktop-pet'

export type PetChannelMessage
  /** A pack was written: a window that plays it reads it again. */
  = | { type: 'pack-saved', id: string }
  /** The editor plays a line on her, cooldown or not; she keeps quiet while the AI replies. */
    | { type: 'preview-line', packId: string, line: PackLine }
