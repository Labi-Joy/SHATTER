import { board, claimedPairs } from './board'
import { pairOfStep, stepsOfPair } from './rules'
import type { Rng } from './rng'
import type { Call, GameEvent, Knowledge, Player, Side } from './types'

export interface BotMind {
  seat: number
  know: Knowledge
  rng: Rng
  /** A bot that plans to cheat. It only becomes an imposter if it actually bluffs or lies. */
  liar: boolean
  /** Own steps it will lie about. */
  lieOn: Set<number>
  /** Chance of bluffing against someone else's call. */
  boldness: number
}

export interface ImposterPlan {
  lieOn: number[]
  boldness: number
}

export function makeMind(seat: number, know: Knowledge, liar: boolean, rng: Rng, plan?: ImposterPlan): BotMind {
  if (liar && plan) return { seat, know, rng, liar, lieOn: new Set(plan.lieOn), boldness: plan.boldness }
  const lieOn = new Set<number>()
  if (liar && know.pair >= 2 && rng() < 0.75) {
    // An early lie kills the crew who know the later steps, and the imposter needs them.
    const [a, b] = stepsOfPair(know.pair)
    lieOn.add(know.pair === 3 || rng() < 0.6 ? b : a)
  }
  return { seat, know, rng, liar, lieOn, boldness: liar ? 0.45 + rng() * 0.35 : 0 }
}

const knownSide = (m: BotMind, step: number): Side | null => {
  const [a, b] = stepsOfPair(m.know.pair)
  return step === a ? m.know.sides[0] : step === b ? m.know.sides[1] : null
}

const flip = (s: Side): Side => (s === 0 ? 1 : 0)

/** `calls` are the calls already made this step, in order. */
export function botCall(m: BotMind, step: number, players: readonly Player[], log: readonly GameEvent[]): Call {
  const known = knownSide(m, step)
  if (!m.liar) return known
  if (known !== null) return m.lieOn.has(step) ? flip(known) : known

  // Contradict a single caller, but only while it won't prove an over-claim.
  const rows = board(players, log, { seat: m.seat, know: m.know }, step).rows
  const mine = claimedPairs(rows, m.seat)
  const others = rows[step].calls.flatMap((c, s) => (s !== m.seat && c !== undefined && c !== null ? [c] : []))
  const free = mine.length === 0 || (mine.length === 1 && mine[0] === pairOfStep(step))
  if (free && step >= 3 && others.length === 1 && m.rng() < m.boldness) return flip(others[0])
  return null
}

/** Pick a side using only public calls and own knowledge. */
export function botJump(m: BotMind, step: number, players: readonly Player[], log: readonly GameEvent[]): Side {
  const known = knownSide(m, step)
  if (known !== null) return known

  const b = board(players, log, { seat: m.seat, know: m.know }, step)
  const caught = new Set(b.suspects.filter((s) => s.certainty === 'caught').map((s) => s.seat))
  const suspect = new Set(b.suspects.filter((s) => s.certainty === 'suspect').map((s) => s.seat))
  const proven = (seat: number) =>
    b.rows.some((r) => pairOfStep(r.step) === pairOfStep(step) && r.verdicts[seat] === 'true')

  const weight: [number, number] = [0, 0]
  b.rows[step].calls.forEach((c, seat) => {
    if (seat === m.seat || c === undefined || c === null) return
    // A proven liar's call is weak evidence for the other side.
    if (caught.has(seat)) {
      weight[flip(c)] += 0.6
      return
    }
    let w = suspect.has(seat) ? 0.5 : 1
    if (proven(seat)) w += 1
    weight[c] += w
  })
  if (weight[0] === weight[1]) return m.rng() < 0.5 ? 0 : 1
  return weight[0] > weight[1] ? 0 : 1
}
