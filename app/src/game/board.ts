import { pairOfStep } from './rules'
import { PLAYERS, STEPS, type Call, type GameEvent, type Knowledge, type Player, type Side } from './types'
import { pairName, sideName, stepName } from './words'

export type Verdict = 'true' | 'lie' | null

export interface BoardRow {
  step: number
  safe: Side | null
  calls: (Call | undefined)[]
  verdicts: Verdict[]
  fell: number[]
}

export type Certainty = 'caught' | 'suspect'

export interface Suspicion {
  seat: number
  certainty: Certainty
  reason: string
}

export interface Board {
  rows: BoardRow[]
  suspects: Suspicion[]
  sentence: string
}

/** Last call per seat per step, and what each player has claimed to know. */
function collect(log: readonly GameEvent[]) {
  const rows: BoardRow[] = Array.from({ length: STEPS }, (_, step) => ({
    step,
    safe: null,
    calls: Array<Call | undefined>(PLAYERS).fill(undefined),
    verdicts: Array<Verdict>(PLAYERS).fill(null),
    fell: [],
  }))
  for (const e of log) {
    if (e.kind === 'call') rows[e.step].calls[e.seat] = e.side
    else {
      rows[e.step].safe = e.safe
      rows[e.step].fell = e.fell
    }
  }
  for (const r of rows) {
    if (r.safe === null) continue
    r.verdicts = r.calls.map((c) => (c === undefined || c === null ? null : c === r.safe ? 'true' : 'lie'))
  }
  return rows
}

/** Pairs each seat has claimed by calling a side. */
export function claimedPairs(rows: readonly BoardRow[], seat: number): number[] {
  const pairs = new Set<number>()
  for (const r of rows) if (r.calls[seat] !== undefined && r.calls[seat] !== null) pairs.add(pairOfStep(r.step))
  return [...pairs]
}

/**
 * Everything the player can deduce from public calls plus their own panes.
 * Honest players only call what they saw, and each pair of steps is seen by exactly one player.
 */
export function board(
  players: readonly Player[],
  log: readonly GameEvent[],
  me: { seat: number; know: Knowledge | null },
  current: number,
): Board {
  const rows = collect(log)
  const name = (s: number) => (s === me.seat ? 'You' : players[s].name)
  const suspects = new Map<number, Suspicion>()
  const flag = (seat: number, certainty: Certainty, reason: string) => {
    if (seat === me.seat) return
    const prev = suspects.get(seat)
    if (!prev || (prev.certainty === 'suspect' && certainty === 'caught')) suspects.set(seat, { seat, certainty, reason })
  }

  for (const r of rows)
    r.verdicts.forEach((v, seat) => {
      if (v === 'lie')
        flag(seat, 'caught', `${name(seat)} called ${stepName(r.step)} ${sideName(r.calls[seat] as Side)}. It was ${sideName(r.safe as Side)}. A wrong call makes you an imposter.`)
    })

  for (let seat = 0; seat < players.length; seat++) {
    const pairs = claimedPairs(rows, seat)
    if (me.know && pairs.includes(me.know.pair))
      flag(seat, 'caught', `You saw ${pairName(me.know.pair)}. ${name(seat)} called one of them without seeing it: a bluff.`)
    if (pairs.length > 1)
      flag(seat, 'caught', `${name(seat)} called steps from two different pairs. Nobody saw more than one pair: a bluff.`)
  }

  const byPair = new Map<number, number[]>()
  for (let seat = 0; seat < players.length; seat++)
    for (const p of claimedPairs(rows, seat)) byPair.set(p, [...(byPair.get(p) ?? []), seat])
  for (const [pair, seats] of byPair) {
    if (seats.length < 2) continue
    const others = seats.filter((s) => s !== me.seat)
    for (const s of others)
      flag(s, 'suspect', `${seats.map(name).join(' and ')} ${seats.length === 2 ? 'both' : 'all'} claim ${pairName(pair)}. Only one person knows each pair.`)
  }

  const list = [...suspects.values()].sort((a, b) => (a.certainty === b.certainty ? 0 : a.certainty === 'caught' ? -1 : 1))
  return { rows, suspects: list, sentence: summarize(rows, list, name, current) }
}

function summarize(rows: BoardRow[], suspects: Suspicion[], name: (s: number) => string, current: number): string {
  const caught = suspects.find((s) => s.certainty === 'caught')
  if (caught) return caught.reason
  const suspect = suspects[0]
  if (suspect) return `${suspect.reason} At least one of them is bluffing.`
  const row = rows[current]
  if (!row) return 'The bridge is behind you.'
  const callers = row.calls.flatMap((c, s) => (c === undefined || c === null ? [] : [s]))
  if (callers.length === 0) return `Nobody has called ${stepName(current)} yet.`
  const side = row.calls[callers[0]] as Side
  return `${name(callers[0])} called ${stepName(current)} ${sideName(side)}. Nobody disagrees.`
}
