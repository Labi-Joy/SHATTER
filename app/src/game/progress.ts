import type { Outcome } from './types'

export interface Progress {
  tutorialDone: boolean
  name: string
  coins: number
  /** Skin ids bought in the shop, and the one being worn. */
  owned: string[]
  skin: string
  /** Every match you played, newest first. All stats are worked out from this, so they always agree. */
  history: MatchRecord[]
}

export interface MatchRecord {
  at: number
  mode: 'practice' | 'chain'
  /** You bluffed or lied in this match. */
  imposter: boolean
  survived: boolean
  won: boolean
  coins: number
  /** You left before the end (or the match stopped early): counted as played, never as a win. */
  left?: boolean
  tx?: string
}

const KEY = 'shatter:progress:v1'
const EMPTY: Progress = { tutorialDone: false, name: '', coins: 0, owned: ['frost'], skin: 'frost', history: [] }

const HISTORY = 500

export function loadProgress(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Progress>
    // Older saves kept separate counters that could drift from the history; only known fields are kept.
    return {
      tutorialDone: saved.tutorialDone ?? EMPTY.tutorialDone,
      name: saved.name ?? EMPTY.name,
      coins: saved.coins ?? EMPTY.coins,
      owned: saved.owned ?? EMPTY.owned,
      skin: saved.skin ?? EMPTY.skin,
      history: saved.history ?? [],
    }
  } catch {
    return { ...EMPTY }
  }
}

export interface Stats {
  played: number
  survived: number
  wins: number
  imposterGames: number
  imposterWins: number
}

export function statsOf(history: readonly MatchRecord[]): Stats {
  const s: Stats = { played: 0, survived: 0, wins: 0, imposterGames: 0, imposterWins: 0 }
  for (const h of history) {
    s.played++
    if (h.survived) s.survived++
    if (h.won) s.wins++
    if (h.imposter) s.imposterGames++
    if (h.imposter && h.won) s.imposterWins++
  }
  return s
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Private mode: progress lives for this session only.
  }
}

/** Did seat `you` win this match? Only those who crossed can win, and only on the winning side. */
export function youWon(o: Outcome, you: number): boolean {
  if (!o.survivors.includes(you)) return false
  if (o.winner === 'imposter') return o.imposters.includes(you)
  if (o.winner === 'crew') return !o.imposters.includes(you)
  return false
}

/** Coins for a match: something for showing up, more for crossing, most for winning. On-chain pays double. */
export function coinsFor(o: Outcome, you: number, mode: 'practice' | 'chain') {
  const base = 10 + (o.survivors.includes(you) ? 15 : 0) + (youWon(o, you) ? 50 : 0)
  return mode === 'chain' ? base * 2 : base
}

export function record(p: Progress, o: Outcome, you: number, mode: 'practice' | 'chain' = 'practice'): Progress {
  const won = youWon(o, you)
  const coins = coinsFor(o, you, mode)
  const entry: MatchRecord = { at: Date.now(), mode, imposter: o.imposters.includes(you), survived: o.survivors.includes(you), won, coins }
  return { ...p, coins: p.coins + coins, history: [entry, ...p.history].slice(0, HISTORY) }
}

/** A match you walked away from (or that stopped early): played, lost, no coins. */
export function recordLeft(p: Progress, imposter: boolean, mode: 'practice' | 'chain'): Progress {
  const entry: MatchRecord = { at: Date.now(), mode, imposter, survived: false, won: false, coins: 0, left: true }
  return { ...p, history: [entry, ...p.history].slice(0, HISTORY) }
}
