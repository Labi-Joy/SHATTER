import { PLAYERS, type GameEvent, type Outcome, type Side, type StepResult, type Winner } from './types'

/** Pair p covers steps 2p and 2p+1. */
export const pairOfStep = (step: number) => Math.floor(step / 2)
export const stepsOfPair = (pair: number): [number, number] => [pair * 2, pair * 2 + 1]

export function resolveStep(step: number, safe: Side, jumps: (Side | null)[]): StepResult {
  const fell = jumps.flatMap((j, seat) => (j !== null && j !== safe ? [seat] : []))
  return { step, safe, jumps, fell }
}

/** Seats still standing after the given events. */
export function alive(log: readonly GameEvent[], players = PLAYERS): number[] {
  const dead = new Set(log.flatMap((e) => (e.kind === 'step' ? e.fell : [])))
  return Array.from({ length: players }, (_, i) => i).filter((s) => !dead.has(s))
}

/**
 * Who played dishonestly: anyone who called a pane outside their own pair (a bluff, even a lucky
 * one) or called their own pane wrong (a lie). Staying quiet is always honest. Same rule as the contract.
 */
export function impostersOf(log: readonly GameEvent[], layout: readonly Side[], pairs: readonly number[]): number[] {
  const out = new Set<number>()
  for (const e of log) {
    if (e.kind !== 'call' || e.side === null) continue
    if (pairs[e.seat] !== pairOfStep(e.step) || e.side !== layout[e.step]) out.add(e.seat)
  }
  return [...out].sort((a, b) => a - b)
}

/**
 * The honest players who cross share the pot, unless an imposter also crosses with fewer than
 * two honest players beside them: then the imposters who crossed take it. No imposters at all
 * means everyone who crossed wins.
 */
export function winner(survivors: readonly number[], imposters: readonly number[]): Winner {
  const impCrossed = survivors.some((s) => imposters.includes(s))
  const honest = survivors.filter((s) => !imposters.includes(s)).length
  if (impCrossed && honest < 2) return 'imposter'
  if (honest > 0) return 'crew'
  return 'none'
}

export function outcome(log: readonly GameEvent[], imposters: number[]): Outcome {
  const survivors = alive(log)
  return { imposters, survivors, winner: winner(survivors, imposters) }
}
