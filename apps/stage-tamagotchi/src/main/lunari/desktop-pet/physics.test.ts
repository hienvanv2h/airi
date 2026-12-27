import type { PetArena, PetBody, PetStepResult } from './physics'

import { describe, expect, it } from 'vitest'

import { createVelocityTracker, isThrow, PET_PHYSICS, releaseBody, stepBody, timeToFloor } from './physics'

const arena: PetArena = { left: 0, right: 1920, ceiling: 300, floor: 1032 }

/** Runs the loop at 60 Hz until she settles, and keeps every step. */
function simulate(start: PetBody, maxSeconds = 10, within: PetArena = arena) {
  const steps: PetStepResult[] = []
  let body = start
  for (let t = 0; t < maxSeconds; t += 1 / 60) {
    const result = stepBody(body, 1 / 60, within)
    steps.push(result)
    body = result.body
    if (result.settled)
      break
  }
  return { body, steps, landings: steps.flatMap(step => step.landed ? [step.landed] : []) }
}

describe('releaseBody', () => {
  it('drops her straight down after a slow hand', () => {
    const body = releaseBody(500, 300, { x: 100, y: -50 }, 1)
    expect(body.vx).toBe(0)
    expect(body.vy).toBe(0)
  })

  it('keeps the hand speed of a throw, scaled by the strength', () => {
    const body = releaseBody(500, 300, { x: 1000, y: -400 }, 0.5)
    expect(body.vx).toBe(500)
    expect(body.vy).toBe(-200)
  })

  it('limits the speed of a very fast throw', () => {
    const body = releaseBody(500, 300, { x: 10000, y: 0 }, 1)
    expect(body.vx).toBe(PET_PHYSICS.maxThrowSpeed)
  })

  it('never throws with a strength of 0', () => {
    const body = releaseBody(500, 300, { x: 3000, y: 0 }, 0)
    expect(body.vx).toBe(0)
    expect(isThrow({ x: 3000, y: 0 }, 0)).toBe(false)
  })
})

describe('isThrow', () => {
  it('counts only a fast hand as a throw', () => {
    expect(isThrow({ x: 400, y: 0 }, 1)).toBe(false)
    expect(isThrow({ x: 1200, y: 0 }, 1)).toBe(false)
    expect(isThrow({ x: 1600, y: 0 }, 1)).toBe(true)
  })
})

describe('stepBody', () => {
  it('lands her softly from a short drop and stops', () => {
    const { body, landings } = simulate(releaseBody(800, 1032 - 100, { x: 0, y: 0 }, 1))
    expect(body.y).toBe(arena.floor)
    expect(body.grounded).toBe(true)
    expect(landings).toEqual(['soft'])
  })

  it('lands her hard from the top of the screen, bounces once, then stays', () => {
    const { body, steps, landings } = simulate(releaseBody(800, arena.ceiling, { x: 0, y: 0 }, 1))
    expect(landings).toEqual(['hard'])
    expect(steps.some(step => step.body.vy < 0)).toBe(true)
    // She comes down once, at the end of the bounce, not as she first touches the floor.
    const firstContact = steps.findIndex(step => step.landed)
    const down = steps.flatMap((step, index) => step.grounded ? [index] : [])
    expect(down).toHaveLength(1)
    expect(down[0]).toBeGreaterThan(firstContact)
    expect(body.y).toBe(arena.floor)
    expect(body.grounded).toBe(true)
  })

  it('takes under a second to fall the height of a 1080p screen', () => {
    const { steps } = simulate(releaseBody(800, 0, { x: 0, y: 0 }, 1), 10, { ...arena, ceiling: 0 })
    const firstContact = steps.findIndex(step => step.landed)
    expect(firstContact / 60).toBeLessThan(1)
  })

  it('bounces her back from a side at half speed when she was only let go in motion', () => {
    const start = releaseBody(1910, 500, { x: 1000, y: 0 }, 1)
    const result = stepBody(start, 1 / 60, arena)
    expect(result.body.x).toBe(arena.right)
    expect(result.body.vx).toBeCloseTo(-500)
    expect(result.hit).toBe('side')
  })

  it('keeps more of the speed of a throw off a side, and goes up a little', () => {
    const start = releaseBody(1900, 500, { x: 2000, y: 0 }, 1)
    const result = stepBody(start, 1 / 60, arena)
    expect(result.body.vx).toBeCloseTo(-2000 * PET_PHYSICS.flightSideRestitution)
    expect(result.body.vy).toBeLessThan(0)
  })

  it('bounces her down from the ceiling slowly', () => {
    const start = releaseBody(800, 310, { x: 0, y: -2000 }, 1)
    const result = stepBody(start, 1 / 60, arena)
    expect(result.body.y).toBe(arena.ceiling)
    expect(result.hit).toBe('top')
    expect(result.body.vy).toBeGreaterThan(0)
    expect(result.body.vy).toBeLessThan(1000)
  })

  it('takes a throw up into a corner from the ceiling to the side before the floor', () => {
    const { steps } = simulate(releaseBody(1100, 700, { x: 2000, y: -1700 }, 1))
    const landed = steps.findIndex(step => step.landed)
    expect(steps.slice(0, landed).flatMap(step => step.hit ? [step.hit] : [])).toEqual(['top', 'side'])
  })

  it('flies only after a throw, and until she reaches the floor', () => {
    expect(releaseBody(800, 500, { x: 1000, y: 0 }, 1).flies).toBe(false)
    const { steps } = simulate(releaseBody(800, 500, { x: 1800, y: -500 }, 1))
    const landed = steps.findIndex(step => step.landed)
    expect(steps.slice(0, landed).every(step => step.body.flies)).toBe(true)
    expect(steps.slice(landed).some(step => step.body.flies)).toBe(false)
  })

  it('knows in how long she reaches the floor', () => {
    const start = releaseBody(300, 500, { x: 1400, y: -300 }, 1)
    const { steps } = simulate(start)
    expect(Math.abs(steps.findIndex(step => step.landed) / 60 - timeToFloor(start, arena))).toBeLessThan(0.04)
    expect(timeToFloor({ ...start, y: arena.floor + 20, vy: 100 }, arena)).toBe(0)
  })

  it('is not hurt by the fall alone, however high she was tugged', () => {
    const { body, landings } = simulate(releaseBody(800, 600, { x: 0, y: -1100 }, 1))
    expect(landings).toEqual(['hard'])
    expect(body.hurt).toBe(false)
  })

  it('is hurt when a throw slams her into a side, the ceiling or the floor', () => {
    expect(simulate(releaseBody(1700, 700, { x: 2500, y: 0 }, 1)).body.hurt).toBe(true)
    expect(simulate(releaseBody(800, 400, { x: 0, y: -2500 }, 1)).body.hurt).toBe(true)
    expect(simulate(releaseBody(800, 900, { x: 0, y: 2000 }, 1)).body.hurt).toBe(true)
    expect(simulate(releaseBody(1700, 700, { x: 700, y: 0 }, 1)).body.hurt).toBe(false)
  })

  it('never leaves the arena, whatever the throw', () => {
    for (const velocity of [{ x: -3000, y: -3000 }, { x: 3000, y: 1000 }, { x: 0, y: 3000 }]) {
      const { steps } = simulate(releaseBody(960, 400, velocity, 1))
      for (const { body } of steps) {
        expect(body.x).toBeGreaterThanOrEqual(arena.left)
        expect(body.x).toBeLessThanOrEqual(arena.right)
        expect(body.y).toBeLessThanOrEqual(arena.floor)
        expect(body.y).toBeGreaterThanOrEqual(arena.ceiling)
      }
    }
  })

  it('slides her along the floor after a sideways throw, then stops', () => {
    const { body, steps } = simulate(releaseBody(400, 1000, { x: 1500, y: 0 }, 1))
    expect(body.x).toBeGreaterThan(400)
    expect(body.vx).toBe(0)
    expect(steps.at(-1)?.settled).toBe(true)
  })

  it('lifts her onto the floor when released below it', () => {
    const result = stepBody(releaseBody(800, 1060, { x: 0, y: 0 }, 1), 1 / 60, arena)
    expect(result.body.y).toBe(arena.floor)
    expect(result.landed).toBe('soft')
  })

  it('limits a long step so she cannot pass through the floor', () => {
    const result = stepBody(releaseBody(800, 1000, { x: 0, y: 0 }, 1), 5, arena)
    expect(result.body.y).toBeLessThanOrEqual(arena.floor)
    expect(result.body.y).toBeLessThan(1010)
  })
})

describe('createVelocityTracker', () => {
  it('measures a steady hand', () => {
    const tracker = createVelocityTracker(80)
    for (let t = 0; t <= 160; t += 16)
      tracker.add(t, t * 2, 0)
    expect(tracker.velocity().x).toBeCloseTo(2000)
  })

  it('reads a hand that stopped before the release as still', () => {
    const tracker = createVelocityTracker(80)
    for (let t = 0; t <= 160; t += 16)
      tracker.add(t, t * 2, 0)
    for (let t = 176; t <= 300; t += 16)
      tracker.add(t, 320, 0)
    expect(tracker.velocity().x).toBe(0)
  })

  it('reads nothing from a single sample', () => {
    const tracker = createVelocityTracker()
    tracker.add(0, 10, 10)
    expect(tracker.velocity()).toEqual({ x: 0, y: 0 })
  })
})
