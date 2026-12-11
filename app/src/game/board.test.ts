import { describe, expect, it } from 'vitest'
import { board } from './board'
import type { GameEvent, Knowledge, Player } from './types'

const players: Player[] = ['You', 'Juno', 'Vex', 'Rook'].map((name, seat) => ({ seat, name, color: '#fff', bot: seat > 0 }))
const crew: Knowledge = { pair: 2, sides: [0, 1] }

describe('calls board', () => {
  it('says when nobody has called', () => {
    expect(board(players, [], { seat: 0, know: crew }, 0).sentence).toBe('Nobody has called step 1 yet.')
  })

  it('reports a lone call', () => {
    const log: GameEvent[] = [{ kind: 'call', step: 0, seat: 1, side: 0 }]
    expect(board(players, log, { seat: 0, know: crew }, 0).sentence).toBe('Juno called step 1 left. Nobody disagrees.')
  })

  it('flags two players claiming the same pair', () => {
    const log: GameEvent[] = [
      { kind: 'call', step: 0, seat: 1, side: 0 },
      { kind: 'call', step: 1, seat: 2, side: 1 },
    ]
    const b = board(players, log, { seat: 0, know: crew }, 1)
    expect(b.suspects.map((s) => s.seat).sort()).toEqual([1, 2])
    expect(b.sentence).toContain('Juno and Vex both claim steps 1–2')
  })

  it('catches a call proven wrong', () => {
    const log: GameEvent[] = [
      { kind: 'call', step: 0, seat: 3, side: 1 },
      { kind: 'step', step: 0, safe: 0, jumps: [0, 0, 0, 1], fell: [3] },
    ]
    const b = board(players, log, { seat: 0, know: crew }, 1)
    expect(b.suspects[0]).toMatchObject({ seat: 3, certainty: 'caught' })
    expect(b.rows[0].verdicts[3]).toBe('lie')
  })

  it('catches anyone who calls a step you know', () => {
    const log: GameEvent[] = [{ kind: 'call', step: 4, seat: 2, side: 1 }]
    const b = board(players, log, { seat: 0, know: crew }, 4)
    expect(b.suspects[0]).toMatchObject({ seat: 2, certainty: 'caught' })
  })

  it('catches over-claimers', () => {
    const log: GameEvent[] = [
      { kind: 'call', step: 0, seat: 1, side: 0 },
      { kind: 'call', step: 6, seat: 1, side: 0 },
    ]
    expect(board(players, log, { seat: 0, know: crew }, 6).suspects[0]).toMatchObject({ seat: 1, certainty: 'caught' })
  })
})
