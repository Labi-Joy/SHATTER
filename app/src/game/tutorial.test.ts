import { describe, expect, it } from 'vitest'
import { board } from './board'
import { createPracticeEngine } from './engine'
import { TUTORIAL, TUTORIAL_NAMES } from './tutorial'
import type { GameEvent, Side } from './types'

/** Plays the tutorial exactly as the guide tells the player to. */
async function guided(seed: number) {
  const e = createPracticeEngine({ ...TUTORIAL, seed, names: TUTORIAL_NAMES })
  const know = await e.knowledge()
  const log: GameEvent[] = []
  const lessons: string[] = []
  for (let step = 0; step < 8; step++) {
    const mine = Math.floor(step / 2) === know.pair ? know.sides[step % 2] : undefined
    if (mine !== undefined) log.push({ kind: 'call', step, seat: 0, side: mine })
    const calls = await e.call(step, mine)
    for (const c of calls) log.push({ kind: 'call', step, ...c })
    let side: Side
    if (mine !== undefined) side = mine
    else if (step < 2) side = calls.find((c) => c.seat === 1)!.side as Side
    else if (step < 6) side = calls.find((c) => c.seat === 2)!.side as Side
    else side = (1 - (calls.find((c) => c.seat === 3)!.side as Side)) as Side
    const r = await e.jump(step, side)
    log.push({ kind: 'step', ...r })
    if (step === 3) lessons.push(board(e.players, log, { seat: 0, know }, 3).suspects[0]?.certainty ?? '')
  }
  return { out: await e.finish(), lessons }
}

describe('tutorial', () => {
  it('teaches the lesson and is winnable by following the guide', async () => {
    for (let seed = 0; seed < 50; seed++) {
      const { out, lessons } = await guided(seed)
      expect(lessons[0]).toBe('caught')
      expect(out.survivors).toContain(0)
      expect(out.winner).toBe('crew')
      expect(out.imposters).toEqual([3])
    }
  })
})
