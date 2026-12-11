export const STEPS = 8
export const PLAYERS = 4

/** 0 = left, 1 = right. */
export type Side = 0 | 1
export type Call = Side | null

export interface Player {
  seat: number
  name: string
  color: string
  bot: boolean
}

/** What one player privately knows. Nobody is dealt a role: you become an imposter by bluffing or lying. */
export interface Knowledge {
  pair: number
  /** Safe sides of the two steps in `pair`, in order. */
  sides: [Side, Side]
}

export type GameEvent =
  | { kind: 'call'; step: number; seat: number; side: Call }
  | { kind: 'step'; step: number; safe: Side; jumps: (Side | null)[]; fell: number[] }

export type Winner = 'crew' | 'imposter' | 'none'

export interface Outcome {
  /** Everyone who bluffed (called a pane they never saw) or lied (called their own pane wrong). Empty: a fair crossing. */
  imposters: number[]
  survivors: number[]
  winner: Winner
}

export interface StepResult {
  step: number
  safe: Side
  jumps: (Side | null)[]
  fell: number[]
}
