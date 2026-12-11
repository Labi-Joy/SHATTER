import { describe, expect, it } from 'vitest'
import { alive, impostersOf, pairOfStep, resolveStep, stepsOfPair, winner } from './rules'
import type { GameEvent, Side } from './types'

describe('rules', () => {
  it('maps steps to pairs', () => {
    expect(pairOfStep(0)).toBe(0)
    expect(pairOfStep(5)).toBe(2)
    expect(stepsOfPair(3)).toEqual([6, 7])
  })

  it('drops whoever jumped on the weak pane', () => {
    expect(resolveStep(2, 1, [1, 0, null, 1]).fell).toEqual([1])
  })

  it('tracks who is still standing', () => {
    const log = [{ kind: 'step' as const, step: 0, safe: 0 as const, jumps: [0, 1, 0, 1] as (0 | 1)[], fell: [1, 3] }]
    expect(alive(log)).toEqual([0, 2])
  })

  it('applies the win rule', () => {
    expect(winner([0, 1, 2, 3], [3])).toBe('crew')
    expect(winner([0, 3], [3])).toBe('imposter')
    expect(winner([3], [3])).toBe('imposter')
    expect(winner([0, 1, 3], [3])).toBe('crew')
    expect(winner([0], [3])).toBe('crew')
    expect(winner([], [3])).toBe('none')
    // Nobody cheated: everyone who crossed wins.
    expect(winner([0, 1, 2, 3], [])).toBe('crew')
    expect(winner([2], [])).toBe('crew')
    // Several imposters.
    expect(winner([1, 2], [1, 2])).toBe('imposter')
    expect(winner([0, 1, 2], [1, 2])).toBe('imposter')
    expect(winner([0, 3, 1], [1, 2])).toBe('crew')
  })

  it('names only the players who bluffed or lied', () => {
    const layout: Side[] = [0, 1, 0, 1, 0, 1, 0, 1]
    const pairs = [0, 1, 2, 3]
    const call = (step: number, seat: number, side: Side | null): GameEvent => ({ kind: 'call', step, seat, side })
    // Honest calls on your own steps, and staying quiet, never make an imposter.
    expect(impostersOf([call(0, 0, 0), call(1, 0, 1), call(2, 1, 0), call(4, 2, null)], layout, pairs)).toEqual([])
    // A lie on your own step.
    expect(impostersOf([call(6, 3, 1)], layout, pairs)).toEqual([3])
    // A bluff on someone else's step, even a lucky one.
    expect(impostersOf([call(0, 2, 0)], layout, pairs)).toEqual([2])
    // More than one imposter.
    expect(impostersOf([call(0, 2, 1), call(7, 3, 0), call(2, 1, 0)], layout, pairs)).toEqual([2, 3])
  })
})
