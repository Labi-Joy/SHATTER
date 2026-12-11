import { create } from 'zustand'
import { loadProgress, type Progress } from './progress'
import type { GameEvent, Knowledge, Outcome, Player, Side, StepResult } from './types'

export type Phase = 'idle' | 'reveal' | 'call' | 'shout' | 'jump' | 'resolve' | 'ended'
export type Mode = 'practice' | 'tutorial' | 'chain'

export interface MatchState {
  mode: Mode
  phase: Phase
  step: number
  players: Player[]
  you: number
  know: Knowledge | null
  log: GameEvent[]
  /** Your call this step: undefined until you choose, null for quiet. */
  myCall: Side | null | undefined
  myJump: Side | null
  /** Epoch ms when the current prompt answers itself. */
  deadline: number | null
  result: StepResult | null
  outcome: Outcome | null
  /** One line saying what is happening while we wait (e.g. on-chain decryption). */
  status: string | null
  /** Something went wrong talking to the chain; the match stopped. */
  error: string | null
  /** On-chain matches settle after the end screen appears. */
  settle: { state: 'pending' | 'done' | 'failed'; tx?: string } | null
  progress: Progress
}

export const initialMatch = (): Omit<MatchState, 'progress'> => ({
  mode: 'practice',
  phase: 'idle',
  step: 0,
  players: [],
  you: 0,
  know: null,
  log: [],
  myCall: undefined,
  myJump: null,
  deadline: null,
  result: null,
  outcome: null,
  status: null,
  error: null,
  settle: null,
})

export const useGame = create<MatchState>()(() => ({ ...initialMatch(), progress: loadProgress() }))
