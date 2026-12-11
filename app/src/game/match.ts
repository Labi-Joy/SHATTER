import { createPracticeEngine, type Engine, type PracticeOptions } from './engine'
import { record, recordLeft, saveProgress } from './progress'
import { alive, pairOfStep } from './rules'
import { initialMatch, useGame, type MatchState, type Mode } from './store'
import { STEPS, type Call, type Side } from './types'
import { TIMERS } from './data'
import { skinOf } from './skins'
import { staggerTime } from './landing'

type Prompt = 'reveal' | 'call' | 'jump' | 'next'
type Answer = Call | undefined | 'ok'

/** Timing knobs, so tests and the tutorial can run without waiting. */
export interface Pace {
  shout: number
  resolve: number
  timers: boolean
}

export const NORMAL_PACE: Pace = { shout: 650, resolve: 2600, timers: true }

let run = 0
let pending: { prompt: Prompt; resolve: (a: Answer) => void; timer?: ReturnType<typeof setTimeout> } | null = null

const set = (p: Partial<MatchState>) => useGame.setState(p)
const get = () => useGame.getState()
let speed = 1
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms / speed))

/** Speeds the match up while you watch after falling. */
export function fastForward(on: boolean) {
  speed = on ? 4 : 1
}

function ask(prompt: Prompt, seconds: number | null, fallback: () => Answer): Promise<Answer> {
  return new Promise((resolve) => {
    const timer = seconds ? setTimeout(() => answer(prompt, fallback()), seconds * 1000) : undefined
    pending = { prompt, resolve, timer }
    set({ deadline: seconds ? Date.now() + seconds * 1000 : null })
  })
}

/** Called by the interface. Ignored if the match is not waiting for this prompt. */
export function answer(prompt: Prompt, value: Answer) {
  if (!pending || pending.prompt !== prompt) return
  const p = pending
  pending = null
  clearTimeout(p.timer)
  set({ deadline: null })
  p.resolve(value)
}

export function waitingFor(): Prompt | null {
  return pending?.prompt ?? null
}

export function quitMatch() {
  // Leaving mid-match still counts as a match played (and lost); the tutorial never counts.
  const g = get()
  if (g.mode !== 'tutorial' && ['call', 'shout', 'jump', 'resolve'].includes(g.phase)) {
    const progress = recordLeft(g.progress, cheated(g), g.mode === 'chain' ? 'chain' : 'practice')
    saveProgress(progress)
    set({ progress })
  }
  run++
  if (pending) clearTimeout(pending.timer)
  pending = null
  set({ ...initialMatch() })
}

/** Did you bluff or lie before leaving? A call outside your pair, or one the bridge proved wrong. */
function cheated(g: MatchState): boolean {
  return g.log.some((e) => {
    if (e.kind !== 'call' || e.seat !== g.you || e.side === null) return false
    if (g.know && pairOfStep(e.step) !== g.know.pair) return true
    const landed = g.log.find((r) => r.kind === 'step' && r.step === e.step)
    return !!landed && landed.kind === 'step' && landed.safe !== e.side
  })
}

export interface StartOptions extends PracticeOptions {
  mode?: Mode
  pace?: Pace
  engine?: Engine
  /** For engines that need setup first, like opening a room on-chain. */
  makeEngine?: () => Promise<Engine>
}

/** Runs a match; a failure (usually the network) stops it with a message instead of hanging. */
export async function startMatch(opts: StartOptions = {}) {
  const my = run + 1
  try {
    await play(opts)
  } catch (e) {
    if (my !== run) return
    if (pending) clearTimeout(pending.timer)
    pending = null
    set({ status: null, deadline: null, error: (e as Error).message || 'Something went wrong.' })
  }
}

async function play(opts: StartOptions) {
  quitMatch()
  fastForward(false)
  const my = run
  const live = () => my === run
  const pace = opts.pace ?? NORMAL_PACE
  set({ mode: opts.mode ?? 'practice', status: 'Dealing the panes…' })
  const engine = opts.engine ?? (opts.makeEngine ? await opts.makeEngine() : createPracticeEngine({ ...opts, name: opts.name ?? (get().progress.name || 'You') }))
  if (!live()) return
  // You wear your equipped skin; the other seats keep their colours.
  const skin = skinOf(get().progress.skin).color
  set({ players: engine.players.map((p) => (p.seat === engine.you ? { ...p, color: skin } : p)), you: engine.you })
  const know = await engine.knowledge()
  if (!live()) return
  set({ know, phase: 'reveal', status: null })
  await ask('reveal', null, () => 'ok')
  if (!live()) return

  // Rejoining a room mid-match: the steps already played go straight into the log.
  const done = engine.history ?? []
  if (done.length) set({ log: done.map((r) => ({ kind: 'step' as const, ...r })) })
  const over = done.length > 0 && alive(get().log).length === 0

  for (let step = over ? STEPS : done.length; step < STEPS; step++) {
    const youAlive = () => alive(get().log).includes(engine.you)
    set({ step, myCall: undefined, myJump: null, result: null })

    let mine: Answer = undefined
    if (youAlive()) {
      set({ phase: 'call' })
      mine = await ask('call', pace.timers ? TIMERS.call : null, () => undefined)
      if (!live()) return
      if (mine !== undefined && mine !== 'ok') {
        set({ myCall: mine, log: [...get().log, { kind: 'call', step, seat: engine.you, side: mine }] })
      }
    }

    set({ phase: 'shout' })
    const calls = await engine.call(step, mine === 'ok' ? undefined : mine)
    if (!live()) return
    for (const c of calls) {
      await wait(pace.shout)
      if (!live()) return
      set({ log: [...get().log, { kind: 'call', step, seat: c.seat, side: c.side }] })
    }

    // With friends, their calls keep arriving while you decide.
    const stopWatching = engine.watchCalls?.(step, (c) => {
      if (!live() || get().step !== step) return
      if (get().log.some((e) => e.kind === 'call' && e.step === step && e.seat === c.seat)) return
      set({ log: [...get().log, { kind: 'call', step, seat: c.seat, side: c.side }] })
    })

    let side: Side | null = null
    if (youAlive()) {
      set({ phase: 'jump' })
      const a = await ask('jump', pace.timers ? TIMERS.jump : null, () => (Math.random() < 0.5 ? 0 : 1))
      if (!live()) return
      side = a === 0 || a === 1 ? a : 0
      set({ myJump: side })
    }

    const result = await engine.jump(step, side)
    stopWatching?.()
    if (!live()) return
    set({ phase: 'resolve', result, log: [...get().log, { kind: 'step', ...result }] })
    // The others land one at a time; a zero pace (tests) skips the show.
    await wait(pace.resolve && pace.resolve + staggerTime(result, engine.you) * 1000)
    if (!live()) return
    if (alive(get().log).length === 0) break
  }

  const outcome = await engine.finish()
  if (!live()) return
  // Any finished match means the player knows the game: the lobby stops forcing the guided crossing.
  const progress = get().mode === 'tutorial' ? { ...get().progress, tutorialDone: true } : { ...record(get().progress, outcome, engine.you, get().mode === 'chain' ? 'chain' : 'practice'), tutorialDone: true }
  saveProgress(progress)
  set({ phase: 'ended', outcome, progress, status: null, settle: engine.settled ? { state: 'pending' } : null })
  engine.settled?.then(
    (tx) => live() && set({ settle: { state: 'done', tx } }),
    () => live() && set({ settle: { state: 'failed' } }),
  )
}
