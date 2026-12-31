import type { PackLine, PackLook, ReactionTrigger } from '../../../shared/lunari/desktop-pet-pack'

/**
 * The channel between the settings pages of the desktop companion and the window she stands in. Both pages share the
 * origin of the app, so a BroadcastChannel reaches across windows without the main process.
 */
export const PET_CHANNEL = 'lunari-desktop-pet'

export type PetChannelMessage
  /** A pack was written: a window that plays it reads it again. */
  = | { type: 'pack-saved', id: string }
  /**
   * The editor plays a line on her, cooldown or not; she keeps quiet while the AI replies. With a look she also shows
   * it, when she stands. `trigger` says when the motion of the line plays: held a while for a grab or a throw, once for
   * a landing.
   */
    | { type: 'preview-line', packId: string, line?: PackLine, look?: PackLook, trigger?: ReactionTrigger }
  /** She goes for a walk now, if she stands and has room. */
    | { type: 'walk' }
  /** The editor asks for the faces of the model on stage. */
    | { type: 'faces-request' }
  /**
   * The faces of the model on stage, as an answer, or when the model changes: each emotion with its variants, none
   * when it has one face, and the body clips it carries. Empty without a model.
   */
    | { type: 'faces', emotions: Record<string, string[]>, clips?: string[] }
  /** The editor shows a body motion of a pack's state on her, when she stands. No motion is the built-in one. */
    | { type: 'preview-motion', packId: string, state: 'hang' | 'fall' | 'land', motion?: string }
