import { describe, expect, it, vi } from 'vitest'

import { asksForDiscreteGpu } from './startup-options'

vi.mock('electron', () => ({ app: {} }))

const started = (...switches: string[]) => (name: string) => switches.includes(name)

describe('asksForDiscreteGpu', () => {
  it('asks unless the user turned it off', () => {
    expect(asksForDiscreteGpu(undefined, started())).toBe(true)
    expect(asksForDiscreteGpu(true, started())).toBe(true)
    expect(asksForDiscreteGpu(false, started())).toBe(false)
  })

  it('lets a switch of the command line win', () => {
    expect(asksForDiscreteGpu(true, started('force_low_power_gpu'))).toBe(false)
    expect(asksForDiscreteGpu(false, started('force_high_performance_gpu'))).toBe(true)
  })
})
