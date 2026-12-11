import { describe, expect, it } from 'vitest'
import { coinsFor, loadProgress, record, recordLeft, statsOf } from './progress'

describe('progress', () => {
  it('pays coins and keeps a history', () => {
    const p = loadProgress()
    const o = { imposters: [3], survivors: [0, 1], winner: 'crew' as const }
    const next = record(p, o, 0, 'chain')
    expect(coinsFor(o, 0, 'practice')).toBe(75)
    expect(next.coins).toBe(p.coins + 150)
    expect(next.history[0]).toMatchObject({ mode: 'chain', won: true, survived: true, imposter: false })
    expect(statsOf(next.history).played).toBe(statsOf(p.history).played + 1)
  })

  it('works every stat out from the history', () => {
    let p = loadProgress()
    p = record(p, { imposters: [0], survivors: [0], winner: 'imposter' }, 0)
    p = record(p, { imposters: [2], survivors: [1], winner: 'crew' }, 0)
    p = recordLeft(p, true, 'practice')
    expect(statsOf(p.history)).toEqual({ played: 3, survived: 1, wins: 1, imposterGames: 2, imposterWins: 1 })
    expect(p.history[0]).toMatchObject({ left: true, won: false, coins: 0 })
  })
})
