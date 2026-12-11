import { board } from '../game/board'
import { alive, pairOfStep } from '../game/rules'
import { useGame } from '../game/store'
import type { Side } from '../game/types'

/** Derived views the in-match panels share. */
export function useMatchView() {
  const s = useGame()
  const living = alive(s.log, s.players.length)
  const youAlive = living.includes(s.you)
  const b = board(s.players, s.log, { seat: s.you, know: s.know }, s.step)
  const knownSide: Side | null =
    s.know && pairOfStep(s.step) === s.know.pair ? s.know.sides[s.step % 2] : null
  const calls = s.log.flatMap((e) => (e.kind === 'call' && e.step === s.step && e.side !== null ? [{ seat: e.seat, side: e.side }] : []))
  return { ...s, living, youAlive, board: b, knownSide, calls }
}
