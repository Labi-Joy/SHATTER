import { describe, expect, it } from 'vitest'
import { createPracticeEngine } from './engine'
import { STEPS, type Side } from './types'

/** Plays a whole match with seat 0 as a simple bot: follows the first call, else guesses. */
async function play(seed: number) {
  const e = createPracticeEngine({ seed })
  const know = await e.knowledge()
  let out = false
  for (let step = 0; step < STEPS; step++) {
    const mine = Math.floor(step / 2) === know.pair ? know.sides[step % 2] : null
    const calls = await e.call(step, out ? undefined : (mine ?? undefined))
    const follow = calls.find((c) => c.side !== null)?.side ?? ((seed + step) % 2 as Side)
    const r = await e.jump(step, out ? null : (mine ?? follow))
    if (r.fell.includes(0)) out = true
  }
  return e.finish()
}

describe('practice engine', () => {
  it('is deterministic for a seed', async () => {
    expect(await play(42)).toEqual(await play(42))
  })

  it('never lets a crew bot fall on a step it knows', async () => {
    for (let seed = 1; seed < 200; seed++) {
      const e = createPracticeEngine({ seed, layout: [0, 1, 0, 1, 0, 1, 0, 1], pairs: [0, 1, 2, 3], liars: [] })
      for (let step = 0; step < STEPS; step++) {
        await e.call(step, undefined)
        const r = await e.jump(step, 0)
        const knower = Math.floor(step / 2)
        if (knower !== 0) expect(r.fell).not.toContain(knower)
      }
    }
  })

  it('has no imposter when nobody bluffs or lies, and everyone who crosses wins', async () => {
    for (let seed = 1; seed < 100; seed++) {
      const e = createPracticeEngine({ seed, liars: [] })
      const know = await e.knowledge()
      for (let step = 0; step < STEPS; step++) {
        const mine = Math.floor(step / 2) === know.pair ? know.sides[step % 2] : null
        const calls = await e.call(step, mine)
        const r = await e.jump(step, mine ?? calls.find((c) => c.side !== null)?.side ?? 0)
        expect(r.fell).toEqual([])
      }
      const o = await e.finish()
      expect(o.imposters).toEqual([])
      expect(o.survivors).toEqual([0, 1, 2, 3])
      expect(o.winner).toBe('crew')
    }
  })

  it('makes you an imposter for a bluff, and nobody else', async () => {
    const e = createPracticeEngine({ seed: 3, liars: [], pairs: [1, 0, 2, 3], layout: [0, 0, 0, 0, 0, 0, 0, 0] })
    await e.call(0, 0) // You never saw step 1: a bluff, even though it's right.
    await e.jump(0, 0)
    for (let step = 1; step < STEPS; step++) {
      await e.call(step, undefined)
      await e.jump(step, 0)
    }
    expect((await e.finish()).imposters).toEqual([0])
  })

  it('is balanced: each side wins a fair share', async () => {
    const tally = { crew: 0, imposter: 0, none: 0 }
    for (let seed = 1; seed <= 2000; seed++) tally[(await play(seed)).winner]++
    const crewRate = tally.crew / 2000
    console.log('balance', tally)
    expect(crewRate).toBeGreaterThan(0.35)
    expect(crewRate).toBeLessThan(0.8)
  })
})
