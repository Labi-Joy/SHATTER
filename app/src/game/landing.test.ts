import { describe, expect, it } from 'vitest'
import { breakAt, jumpers, LAND_DELAY, STAGGER, staggerTime, takeoff } from './landing'
import type { StepResult } from './types'

const r: StepResult = { step: 2, safe: 0, jumps: [0, 1, null, 0], fell: [1] }

describe('landing order', () => {
  it('lands the others one at a time, you excluded', () => {
    expect(jumpers(r, 0)).toEqual([1, 3])
    expect(takeoff(r, 3, 0)).toBe(STAGGER)
    expect(staggerTime(r, 0)).toBe(STAGGER)
  })
  it('breaks the pane under the first player to land on it', () => {
    expect(breakAt(r, 0)).toBe(LAND_DELAY)
    expect(breakAt({ ...r, jumps: [0, 0, null, 1], fell: [3] }, 0)).toBe(STAGGER + LAND_DELAY)
  })
  it('breaks at once when only you stood on it', () => {
    expect(breakAt({ ...r, jumps: [1, 0, null, 0], fell: [0] }, 0)).toBe(LAND_DELAY)
  })
})
