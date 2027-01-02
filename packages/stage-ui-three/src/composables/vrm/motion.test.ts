import type { VRMAnimationMetadata } from './animation-metadata'

import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three'
import { describe, expect, it } from 'vitest'

import { useVRMMotion } from './motion'

function clip(name: string, duration: number) {
  return new AnimationClip(name, duration, [new NumberKeyframeTrack('.position[x]', [0, duration], [0, 1])])
}

function setup(metadata?: VRMAnimationMetadata, fallback = clip('idle', 4)) {
  const root = new Object3D()
  const mixer = new AnimationMixer(root)
  const clips = new Map(Object.keys(metadata?.clips ?? {}).map(name => [name, clip(name, name.startsWith('fidget') ? 3 : 5)]))
  // random() = 0 picks the first clip and the shortest interval.
  const motion = useVRMMotion(mixer, clips, fallback, { metadata, fade: 0.5, random: () => 0 })
  const weightOf = (name: string) => {
    const action = mixer.existingAction(clips.get(name) ?? fallback)
    return action?.enabled ? action.getEffectiveWeight() : 0
  }
  const step = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) {
      motion.update(0.1)
      mixer.update(0.1)
    }
  }
  return { motion, weightOf, step }
}

const metadata: VRMAnimationMetadata = {
  clips: {
    breathing: { bufferView: 0, loop: true },
    fidget_look: { bufferView: 1, loop: false },
    thinking: { bufferView: 2, loop: true },
    fidget_bounce: { bufferView: 3, loop: false },
    arms_crossed: { bufferView: 4, loop: true },
  },
  idle: { base: ['breathing'], fidgets: ['fidget_look'], interval: [2, 4] },
  think: ['thinking'],
  emotions: { happy: ['fidget_bounce'], angry: ['arms_crossed'] },
}

describe('useVRMMotion', () => {
  it('rests in the fallback idle when the model has no base clips', () => {
    const { motion, weightOf, step } = setup()
    step(1)
    expect(motion.currentClip.value).toBe('idle')
    expect(weightOf('idle')).toBe(1)
    // No fidgets: the idle keeps playing.
    step(20)
    expect(motion.currentClip.value).toBe('idle')
  })

  it('plays a fidget after the interval and fades back to the base', () => {
    const { motion, weightOf, step } = setup(metadata)
    expect(motion.currentClip.value).toBe('breathing')

    step(2.1)
    expect(motion.mode.value).toBe('fidget')
    expect(motion.currentClip.value).toBe('fidget_look')
    step(0.6)
    expect(weightOf('fidget_look')).toBe(1)
    expect(weightOf('breathing')).toBe(0)

    // The 3 s fidget starts fading back 0.5 s before its end.
    step(2.0)
    expect(motion.mode.value).toBe('base')
    expect(motion.currentClip.value).toBe('breathing')
    step(0.6)
    expect(weightOf('breathing')).toBe(1)
    expect(weightOf('fidget_look')).toBe(0)
  })

  it('holds a clip without fidgets until released', () => {
    const { motion, weightOf, step } = setup(metadata)
    expect(motion.hold(metadata.think)).toBe(true)
    step(10)
    expect(motion.mode.value).toBe('hold')
    expect(motion.currentClip.value).toBe('thinking')
    expect(weightOf('thinking')).toBe(1)

    motion.release()
    step(0.6)
    expect(motion.currentClip.value).toBe('breathing')
    expect(weightOf('breathing')).toBe(1)
  })

  it('plays a one-shot emotion clip once and returns to the base', () => {
    const { motion, weightOf, step } = setup(metadata)
    expect(motion.playEmotion('happy')).toEqual({ clip: 'fidget_bounce', held: false })
    expect(motion.mode.value).toBe('fidget')
    step(3.1)
    expect(motion.currentClip.value).toBe('breathing')
    step(0.6)
    expect(weightOf('breathing')).toBe(1)
    expect(motion.playEmotion('sad')).toBeUndefined()
  })

  it('reports how long the face lasts for a clip that ends its emotion', () => {
    const startle: VRMAnimationMetadata = {
      ...metadata,
      clips: { ...metadata.clips, fidget_bounce: { bufferView: 3, loop: false, faceSeconds: 0.9 } },
    }
    const { motion } = setup(startle)
    expect(motion.playEmotion('happy')).toEqual({ clip: 'fidget_bounce', held: false, faceSeconds: 0.9 })
  })

  it('holds a looping emotion clip until its own holder releases it', () => {
    // ROOT CAUSE:
    //
    // The stage releases the think clip a few seconds after the reply's first token.
    // The reply's ACT emotion arrives with that token and may hold its own clip; an
    // untagged release would end the emotion clip the moment the think timer fired.
    //
    // We fixed this by tagging holds, so release('think') only ends a think hold.
    const { motion, weightOf, step } = setup(metadata)
    motion.hold(metadata.think, 'think')
    expect(motion.playEmotion('angry')).toEqual({ clip: 'arms_crossed', held: true })
    motion.release('think')
    step(1)
    expect(motion.mode.value).toBe('hold')
    expect(weightOf('arms_crossed')).toBe(1)

    motion.release('emotion')
    step(0.6)
    expect(motion.currentClip.value).toBe('breathing')
    expect(weightOf('breathing')).toBe(1)
  })

  it('fades into and out of a clip over its own fade', () => {
    const quick: VRMAnimationMetadata = {
      ...metadata,
      clips: { ...metadata.clips, fidget_bounce: { bufferView: 3, loop: false, fade: 0.1 } },
    }
    const { motion, weightOf, step } = setup(quick)
    motion.playEmotion('happy')
    step(0.1)
    // The default 0.5 s fade would still be blending here.
    expect(weightOf('fidget_bounce')).toBe(1)
    expect(weightOf('breathing')).toBeCloseTo(0, 5)

    // The 3 s clip hands back to the base only 0.1 s before its end.
    step(2.7)
    expect(motion.currentClip.value).toBe('fidget_bounce')
    step(0.2)
    expect(motion.currentClip.value).toBe('breathing')
    step(0.1)
    expect(weightOf('breathing')).toBe(1)
  })

  it('goes through the base between two non-base clips', () => {
    // ROOT CAUSE:
    //
    // A straight cross-fade between two arm poses swept a hand through the body (seen in AIRI).
    //
    // We fixed this by fading back to the base first, then into the next clip.
    const { motion, weightOf, step } = setup(metadata)
    motion.hold(metadata.think, 'think')
    step(0.6)
    expect(weightOf('thinking')).toBe(1)

    motion.playEmotion('angry')
    expect(motion.currentClip.value).toBe('arms_crossed')
    step(0.3)
    // Still on the way back to the base (0.35 s); the next clip has not started.
    expect(weightOf('arms_crossed')).toBe(0)
    expect(weightOf('breathing')).toBeGreaterThan(0.8)

    step(0.7)
    expect(weightOf('arms_crossed')).toBe(1)
    expect(weightOf('thinking')).toBe(0)
  })

  it('ignores unknown clips', () => {
    const { motion } = setup(metadata)
    expect(motion.play('nope')).toBe(false)
    expect(motion.hold(['nope'])).toBe(false)
    expect(motion.currentClip.value).toBe('breathing')
  })

  // #region lunari:desktop-pet
  it('moves at once between added clips that have a fade of their own', () => {
    const { motion, weightOf, step } = setup(metadata)
    motion.addClip('lunari-hang', clip('lunari-hang', 2), { loop: true, fade: 0.1 })
    motion.addClip('lunari-fall', clip('lunari-fall', 2), { loop: true, fade: 0.1 })
    step(1)
    motion.hold(['lunari-hang'], 'lunari')
    step(1)
    expect(weightOf('breathing')).toBe(0)
    motion.hold(['lunari-fall'], 'lunari')
    step(0.3)
    // No way back through the base between them.
    expect(weightOf('breathing')).toBe(0)
    expect(motion.currentClip.value).toBe('lunari-fall')
  })

  it('holds a clip with a fade given by the caller, at once', () => {
    const { motion, weightOf, step } = setup(metadata)
    motion.hold(metadata.think, 'think')
    step(0.6)
    // A model clip with the default 0.5 s fade, straight from another held clip.
    motion.hold(['arms_crossed'], 'lunari', 0.1)
    step(0.1)
    expect(weightOf('arms_crossed')).toBe(1)
    expect(weightOf('thinking')).toBeCloseTo(0, 5)
    expect(weightOf('breathing')).toBe(0)
  })

  it('holds and plays clips added after it was made', () => {
    const { motion, step } = setup(metadata)
    motion.addClip('lunari-hang', clip('lunari-hang', 2), { loop: true })
    expect(motion.hold(['lunari-hang'], 'lunari')).toBe(true)
    step(3)
    // A looping clip stays past its own length while held.
    expect(motion.currentClip.value).toBe('lunari-hang')
    motion.release('lunari')
    step(1)
    expect(motion.currentClip.value).toBe('breathing')

    motion.addClip('lunari-land', clip('lunari-land', 2))
    expect(motion.play('lunari-land')).toBe(true)
    expect(motion.mode.value).toBe('fidget')
    step(2.5)
    // A one-shot clip fades back to the base by itself.
    expect(motion.currentClip.value).toBe('breathing')
    expect(motion.mode.value).toBe('base')
  })

  it('ends a clip and rests in the base until released, whatever starts meanwhile', () => {
    const { motion, weightOf, step } = setup(metadata)
    motion.playEmotion('happy')
    step(1)
    expect(weightOf('fidget_bounce')).toBe(1)
    motion.rest('lunari-led', 0.3)
    step(0.5)
    expect(motion.currentClip.value).toBe('breathing')
    expect(weightOf('breathing')).toBe(1)
    expect(weightOf('fidget_bounce')).toBe(0)

    // Another clip starts, and ends with the next call.
    motion.hold(['thinking'], 'think')
    step(0.1)
    motion.rest('lunari-led', 0.3)
    step(0.5)
    expect(weightOf('breathing')).toBe(1)
    expect(weightOf('thinking')).toBe(0)

    // No fidget comes, and the one who held before cannot end it.
    step(10)
    motion.release('think')
    expect(motion.currentClip.value).toBe('breathing')
    expect(motion.mode.value).toBe('hold')
    motion.release('lunari-led')
    expect(motion.mode.value).toBe('base')
    step(2.2)
    expect(motion.currentClip.value).toBe('fidget_look')
  })

  it('rests without a jump of the base idle that plays already', () => {
    const mixer = new AnimationMixer(new Object3D())
    const idle = clip('idle', 4)
    const motion = useVRMMotion(mixer, new Map(), idle, { fade: 0.5, random: () => 0 })
    mixer.update(1.5)
    motion.rest('lunari-led', 0.3)
    expect(mixer.existingAction(idle)?.time).toBe(1.5)
  })

  it('lets go of a replaced clip once it has faded out, not before', () => {
    const mixer = new AnimationMixer(new Object3D())
    const motion = useVRMMotion(mixer, new Map(), clip('idle', 4), { fade: 0.5, random: () => 0 })
    const step = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-9; t += 0.1) {
        motion.update(0.1)
        mixer.update(0.1)
      }
    }
    const made = Array.from({ length: 5 }, () => clip('lunari-preview', 2))
    for (const next of made) {
      const shown = made[made.indexOf(next) - 1]
      motion.addClip('lunari-preview', next, { loop: true, fade: 0.2 })
      step(0.1)
      // The clip before is still the one on the model.
      if (shown)
        expect(mixer.existingAction(shown)?.getEffectiveWeight()).toBeGreaterThan(0)
      motion.hold(['lunari-preview'], 'lunari')
      step(1)
      expect(mixer.existingAction(next)?.getEffectiveWeight()).toBe(1)
      if (shown)
        expect(mixer.existingAction(shown)).toBeNull()
    }
    // The idle and the last clip are all that is left.
    expect(mixer.stats.actions.total).toBe(2)
  })
  // #endregion lunari:desktop-pet
})
