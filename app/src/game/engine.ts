import { botCall, botJump, makeMind, type BotMind, type ImposterPlan } from './bots'
import { ROSTER, SEAT_COLORS } from './data'
import { alive, impostersOf, outcome, resolveStep, stepsOfPair } from './rules'
import { mulberry32, randomSeed, shuffle, type Rng } from './rng'
import { PLAYERS, STEPS, type Call, type GameEvent, type Knowledge, type Outcome, type Player, type Side, type StepResult } from './types'

/**
 * The table. Hidden state (layout, pairs, imposter) never leaves it until `finish`.
 * Async so an on-chain implementation can sit behind the same calls.
 */
export interface Engine {
  readonly players: Player[]
  readonly you: number
  knowledge(): Promise<Knowledge>
  /** Records your call, then returns every bot's call for the step in the order they shout. */
  call(step: number, side: Call | undefined): Promise<{ seat: number; side: Call }[]>
  /** Your jump (null if you are out); resolves the step for everyone. */
  jump(step: number, side: Side | null): Promise<StepResult>
  finish(): Promise<Outcome>
  /** Rooms only: reports other players' calls for this step as they arrive. Returns a stop function. */
  watchCalls?(step: number, onCall: (c: { seat: number; side: Side }) => void): () => void
  /** Rooms only: steps already played when you rejoined a match in progress. */
  history?: StepResult[]
  /** On-chain only: resolves with the transaction that settled the match, once it's mined. */
  settled?: Promise<string>
}

/** Same odds as the contract, which ANDs two random bytes per bot. */
export const LIAR_CHANCE = 0.25

export interface PracticeOptions {
  seed?: number
  name?: string
  /** Fixed hidden state, for the tutorial and tests. */
  layout?: Side[]
  pairs?: number[]
  /** Bots that plan to cheat. By default each bot does with about a one-in-four chance, so some matches have none. */
  liars?: number[]
  plan?: ImposterPlan
  names?: readonly string[]
}

export function createPracticeEngine(opts: PracticeOptions = {}): Engine {
  const rng: Rng = mulberry32(opts.seed ?? randomSeed())
  const layout: Side[] = opts.layout ?? Array.from({ length: STEPS }, () => (rng() < 0.5 ? 0 : 1))
  const pairs = opts.pairs ?? shuffle(rng, [0, 1, 2, 3])
  const liars = new Set(opts.liars ?? [1, 2, 3].filter(() => rng() < LIAR_CHANCE))
  const names: readonly string[] = opts.names ?? shuffle(rng, ROSTER)

  const players: Player[] = Array.from({ length: PLAYERS }, (_, seat) => ({
    seat,
    name: seat === 0 ? (opts.name ?? 'You') : names[seat],
    color: SEAT_COLORS[seat],
    bot: seat !== 0,
  }))

  const knowOf = (seat: number): Knowledge => {
    const [a, b] = stepsOfPair(pairs[seat])
    return { pair: pairs[seat], sides: [layout[a], layout[b]] }
  }
  const minds: BotMind[] = players.filter((p) => p.bot).map((p) => makeMind(p.seat, knowOf(p.seat), liars.has(p.seat), rng, opts.plan))
  const log: GameEvent[] = []

  return {
    players,
    you: 0,
    async knowledge() {
      return knowOf(0)
    },
    async call(step, side) {
      if (side !== undefined) log.push({ kind: 'call', step, seat: 0, side })
      const living = new Set(alive(log))
      const out: { seat: number; side: Call }[] = []
      for (const m of shuffle(rng, minds)) {
        if (!living.has(m.seat)) continue
        const s = botCall(m, step, players, log)
        if (s === null) continue
        log.push({ kind: 'call', step, seat: m.seat, side: s })
        out.push({ seat: m.seat, side: s })
      }
      return out
    },
    async jump(step, side) {
      const living = new Set(alive(log))
      const jumps = players.map((p) => {
        if (!living.has(p.seat)) return null
        if (p.seat === 0) return side
        return botJump(minds.find((m) => m.seat === p.seat)!, step, players, log)
      })
      const result = resolveStep(step, layout[step], jumps)
      log.push({ kind: 'step', ...result })
      return result
    },
    async finish() {
      // Judged on what everyone actually said, the same way the contract does.
      return outcome(log, impostersOf(log, layout, pairs))
    },
  }
}
