import { describe, expect, it } from 'vitest'
import { answer, quitMatch, startMatch, waitingFor } from './match'
import { useGame } from './store'

const FAST = { shout: 0, resolve: 0, timers: false }
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Answers every prompt like a cautious player until the match ends. */
async function autoplay() {
  for (let i = 0; i < 500 && useGame.getState().phase !== 'ended'; i++) {
    await tick()
    const s = useGame.getState()
    const w = waitingFor()
    if (w === 'reveal') answer('reveal', 'ok')
    if (w === 'call') answer('call', undefined)
    if (w === 'jump') {
      const call = s.log.find((e) => e.kind === 'call' && e.step === s.step && e.side !== null)
      answer('jump', call && call.kind === 'call' ? call.side : 0)
    }
  }
}

describe('match flow', () => {
  it('plays a full match to an outcome', async () => {
    const done = startMatch({ seed: 7, pace: FAST })
    await autoplay()
    await done
    const s = useGame.getState()
    expect(s.phase).toBe('ended')
    expect(s.outcome).not.toBeNull()
    expect(s.log.filter((e) => e.kind === 'step').length).toBeGreaterThan(0)
  })

  it('a restart ignores the old match', async () => {
    void startMatch({ seed: 1, pace: FAST })
    await tick()
    quitMatch()
    expect(useGame.getState().phase).toBe('idle')
    const done = startMatch({ seed: 2, pace: FAST })
    await autoplay()
    await done
    expect(useGame.getState().phase).toBe('ended')
  })
})
