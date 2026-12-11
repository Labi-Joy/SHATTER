import { decodeEventLog, type Address, type Hex } from 'viem'
import { ROSTER, SEAT_COLORS, WAIT } from '../game/data'
import type { Engine } from '../game/engine'
import { winner } from '../game/rules'
import { mulberry32, randomSeed, shuffle } from '../game/rng'
import { PLAYERS, STEPS, type Knowledge, type Player, type Side, type StepResult } from '../game/types'
import { deploymentOf, NETWORKS } from './networks'
import { shortAddress } from './session'
import { abi, ZERO, decryptFor, encryptBool, friendly, num, prepare, retry, revealFor, revertName, send, within, type OnPhase, type Ready, type Receipt } from './tx'
import type { Wallet } from './wallet'

/** Shatter's address on the wallet's network. */
export const shatterOn = (w: Pick<Wallet, 'net'>) => (deploymentOf(w.net)?.address ?? null) as Address | null
const NO_CALL = 3
const QUIET = 2
const EMPTY = '0x' as Hex
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type Status = (line: string | null) => void

const LINES: Record<Parameters<OnPhase>[0], string> = {
  signing: WAIT.send,
  sending: WAIT.chain,
  encrypting: 'Sealing your jump…',
  decrypting: WAIT.glass,
}

type Sealed = { handle: Hex; proof: Hex }
type RoomRead = { stage: number; step: number; aliveMask: number; humanMask: number; jumpedMask: number; deadline: number; players: Address[]; calls: number[]; imposters: number }

/**
 * The same table as practice, played against the Shatter contract on Amoy or Sepolia: solo against three
 * contract-run players, or in a room with friends. One sponsored transaction per step; encryption is
 * done before the tap, and the final settlement runs after the end screen is up.
 */
export async function createChainEngine(w: Wallet, name: string, status: Status, opts: { room?: bigint } = {}): Promise<Engine & { room: bigint }> {
  const found = shatterOn(w)
  if (!found) throw new Error('Shatter is not deployed on this network yet.')
  const contract: Address = found
  const on: OnPhase = (p) => status(LINES[p])
  const quiet: OnPhase = () => undefined

  const call = async (fn: string, args: unknown[], phase = on, ready?: Ready) => {
    const r = await send(w, contract, fn, args, phase, ready).catch((e) => {
      throw new Error(friendly(e))
    })
    return r
  }
  /** Some moves race other players; losing the race is fine. */
  const callIfStill = (fn: string, args: unknown[]) =>
    send(w, contract, fn, args, quiet).catch((e) => {
      if (!['WrongStage', 'TooEarly', 'AlreadyCalled'].includes(revertName(e) ?? '')) throw new Error(friendly(e))
    })
  const view = <T,>(functionName: string, args: unknown[], blockNumber?: bigint) =>
    within(retry(() => w.pub.readContract({ address: contract, abi, functionName, args, ...(blockNumber ? { blockNumber } : {}) }) as Promise<T>), 60_000, 'Reading the bridge')
  const readRoom = async (blockNumber?: bigint): Promise<RoomRead> => {
    const r = await view<readonly unknown[]>('room', [room], blockNumber)
    return { stage: Number(r[0]), step: Number(r[1]), aliveMask: Number(r[2]), humanMask: Number(r[3]), jumpedMask: Number(r[4]), deadline: Number(r[5]), players: [...(r[6] as Address[])], calls: [...(r[7] as readonly number[])].map(Number), imposters: Number(r[8]) }
  }

  let sealed: Promise<[Sealed, Sealed]> | null = null
  const seal = () => {
    sealed = Promise.all([encryptBool(w, contract, false, quiet), encryptBool(w, contract, true, quiet)])
    sealed.catch(() => (sealed = null))
  }
  // Warm the encryption engine while the room is being mined, not after.
  seal()

  let room: bigint
  let fromBlock: bigint
  if (opts.room === undefined) {
    status(`Opening a room on ${NETWORKS[w.net].short}…`)
    const r = await call('playSolo', [], (p) => p === 'sending' && status('Building the bridge…'))
    room = roomFrom(r)
    fromBlock = r.blockNumber
  } else {
    room = opts.room
    // The room has only just started; public nodes cap how far back a log search may reach.
    fromBlock = (await w.pub.getBlockNumber()) - 100n
  }
  const start = await readRoom()
  const seat = start.players.findIndex((p) => p.toLowerCase() === w.address.toLowerCase())
  if (seat < 0) throw new Error("You don't have a seat in this room.")
  if (!(start.humanMask & (1 << seat))) throw new Error('You left this match, so a bot has your seat now.')
  /** Seats people play. Someone who leaves mid-match hands their seat to a bot. */
  let humans = start.humanMask
  const solo = humans === 1 << seat

  const names = shuffle(mulberry32(Number(room % 100000n) + 7), ROSTER)
  const players: Player[] = Array.from({ length: PLAYERS }, (_, s) => {
    const human = (humans & (1 << s)) !== 0
    // A seat someone sat in keeps their address, even after a bot takes it over: everyone sees the same name.
    const sat = start.players[s] && !/^0x0{40}$/i.test(start.players[s])
    return { seat: s, name: s === seat ? name : sat ? shortAddress(start.players[s]) : names[s], color: SEAT_COLORS[s === seat ? 0 : s === 0 ? seat : s], bot: !human }
  })

  let alive = 0x0f
  let myCall = NO_CALL
  /** Both possible jumps, built while you decide (solo only: a room may have a call in flight). */
  let ready: Promise<[Ready?, Ready?]> | null = null
  const jumpArgs = (enc: Sealed) => [room, solo ? myCall : NO_CALL, enc.handle, enc.proof, prev.clear, prev.proof]
  let prev = { clear: EMPTY, proof: EMPTY }
  /** The settling proof, and the bluff mask it opens. */
  let finalClear: { clear: Hex; proof: Hex; cheats: number } | null = null
  /** The safe side of the last step played, to judge its calls before the contract does. */
  let lastSafe: Side | null = null
  /** The step whose result `prev` proves. */
  let lastStep = -1

  // Your panes decrypt as soon as the room exists.
  const knowing = (async () => {
    const h = await view<Hex>('infoOf', [room, seat])
    return num((await decryptFor(w, contract, [h], quiet))(h))
  })()
  knowing.catch(() => undefined)

  const botSeats = () => [0, 1, 2, 3].filter((s) => !(humans & (1 << s)) && alive & (1 << s))
  const callsFrom = (hs: Hex[], values: Record<string, unknown>) =>
    shuffle(
      mulberry32(randomSeed()),
      botSeats()
        .map((s) => ({ seat: s, side: num(values[hs[s]]) }))
        .filter((c) => c.side <= 1)
        .map((c) => ({ seat: c.seat, side: c.side as Side })),
    )
  const decryptCalls = async (hs: Hex[]) => {
    const bots = botSeats()
    if (!bots.length) return []
    const pub = await revealFor(w, bots.map((s) => hs[s]))
    return callsFrom(hs, pub.clearValues as Record<string, unknown>)
  }
  /** Right after a start, a lagging node can still show empty handles: wait until the calls exist. */
  const firstCalls = async () => {
    for (let i = 0; ; i++) {
      const hs = await view<Hex[]>('botCalls', [room])
      if (botSeats().every((s) => hs[s] && hs[s] !== ZERO) || i >= 20) return decryptCalls(hs)
      await wait(1500)
    }
  }
  let nextCalls: Promise<{ seat: number; side: Side }[]> = firstCalls()

  /** The step's result handle and the block it was posted in, from the contract's own event. */
  async function pendingOf(step: number): Promise<{ handle: Hex; block: bigint }> {
    for (;;) {
      const logs = await retry(() => w.pub.getContractEvents({ address: contract, abi, eventName: 'StepPending', args: { room }, fromBlock }))
      const hit = (logs as unknown as { args: { step: number; result: Hex }; blockNumber: bigint }[]).find((l) => Number(l.args.step) === step)
      if (hit) return { handle: hit.args.result, block: hit.blockNumber }
      if (!solo) {
        // Someone may be away: once the turn timer is up, anyone can make the step land.
        const r = await readRoom()
        if (r.stage === 1 && r.step === step && Date.now() / 1000 > r.deadline + 3) await callIfStill('resolve', [room])
      }
      await wait(2500)
    }
  }

  function pendingIn(r: Receipt, step: number): { handle: Hex; block: bigint } | null {
    for (const log of r.logs) {
      if (log.address.toLowerCase() !== contract.toLowerCase()) continue
      try {
        const e = decodeEventLog({ abi, data: log.data, topics: log.topics })
        const a = e.args as unknown as { room: bigint; step: number; result: Hex }
        if (e.eventName === 'StepPending' && a.room === room && Number(a.step) === step) return { handle: a.result, block: r.blockNumber }
      } catch {
        // Not one of ours.
      }
    }
    return null
  }

  /**
   * Posts the result of `step` on-chain. In a room every spectator tries; whoever comes second gets
   * a revert (wrong stage, or a proof for a step that has moved on), which is fine once the room has.
   */
  async function revealLast(step: number) {
    try {
      await send(w, contract, 'reveal', [room, prev.clear, prev.proof], quiet)
    } catch (e) {
      const r = await readRoom()
      if (!(r.step > step || r.aliveMask === 0 || r.stage === 3)) throw new Error(friendly(e))
    }
  }

  /** Decrypts a step's result (and the next calls) and applies it. `block` pins reads to the step's own block. */
  async function land(step: number, h: Hex, block?: bigint): Promise<StepResult> {
    const last = step === STEPS - 1
    let pub: Awaited<ReturnType<typeof revealFor>>
    let callValues: Record<string, unknown> = {}
    let calls: Hex[] = []
    let imp: Hex | null = null
    if (last) {
      // The proof must cover exactly the handles the contract checks.
      imp = await view<Hex>('cheatsHandle', [room], block)
      pub = await revealFor(w, [h, imp])
    } else {
      // The next calls are display only, so they decrypt alongside the result.
      ;[pub, callValues] = await Promise.all([
        revealFor(w, [h]),
        view<Hex[]>('botCalls', [room], block).then(async (hs) => {
          calls = hs
          return botSeats().length ? ((await revealFor(w, botSeats().map((s) => hs[s]))).clearValues as Record<string, unknown>) : {}
        }),
      ])
    }
    status(null)

    const v = num(pub.clearValues[h as `0x${string}`])
    const safe = ((v >> 4) & 1) as Side
    const fellMask = v & alive & 0x0f
    lastSafe = safe
    const jumps = players.map((p) => (alive & (1 << p.seat) ? ((fellMask & (1 << p.seat) ? 1 - safe : safe) as Side) : null))
    const fell = players.flatMap((p) => (fellMask & (1 << p.seat) ? [p.seat] : []))
    alive &= ~fellMask

    if (last) finalClear = { clear: pub.abiEncodedClearValues, proof: pub.decryptionProof, cheats: num(pub.clearValues[imp as `0x${string}`]) }
    else {
      prev = { clear: pub.abiEncodedClearValues, proof: pub.decryptionProof }
      lastStep = step
      nextCalls = Promise.resolve(callsFrom(calls, callValues))
    }
    return { step, safe, jumps, fell }
  }

  /** Steps already played when you (re)join a room mid-match: rebuilt from the chain, so you carry on. */
  const history: StepResult[] = []
  /** The step you'd already jumped on before rejoining, if any. */
  let jumpedAt = -1
  if (opts.room !== undefined && (start.step > 0 || start.stage === 2 || start.jumpedMask & (1 << seat))) {
    status('Catching up with the room…')
    const head = await w.pub.getBlockNumber()
    const logs = (await retry(() =>
      w.pub.getContractEvents({ address: contract, abi, eventName: 'StepResolved', args: { room }, fromBlock: head > 9_000n ? head - 9_000n : 0n }),
    )) as unknown as { args: { step: number; safe: number; fellMask: number } }[]
    for (const l of [...logs].sort((a, b) => Number(a.args.step) - Number(b.args.step))) {
      const safe = Number(l.args.safe) as Side
      const fellMask = Number(l.args.fellMask) & alive
      history.push({
        step: Number(l.args.step),
        safe,
        jumps: players.map((p) => (alive & (1 << p.seat) ? ((fellMask & (1 << p.seat) ? 1 - safe : safe) as Side) : null)),
        fell: players.flatMap((p) => (fellMask & (1 << p.seat) ? [p.seat] : [])),
      })
      alive &= ~fellMask
    }
    // A result already on-chain but not yet applied: read it now, as everyone else is about to.
    if (start.stage === 2) history.push(await land(start.step, await view<Hex>('pendingResult', [room])))
    else if (start.jumpedMask & (1 << seat)) jumpedAt = start.step
    status(null)
  }

  const engine: Engine & { room: bigint } = {
    room,
    history,
    players,
    you: seat,
    async knowledge(): Promise<Knowledge> {
      status('Reading your panes…')
      const v = await knowing
      status(null)
      return { pair: v & 3, sides: [((v >> 2) & 1) as Side, ((v >> 3) & 1) as Side] }
    },
    async call(_step, side) {
      const code = side === undefined ? NO_CALL : side === null ? QUIET : side
      // Alone, your call rides with your jump. With friends it goes now, so they hear it first.
      if (solo) {
        myCall = code
        ready = (sealed ?? (seal(), sealed!)).then(([l, r]) => [prepare(w, contract, 'jump', jumpArgs(l)), prepare(w, contract, 'jump', jumpArgs(r))] as [Ready?, Ready?])
        ready.catch(() => undefined)
      } else if (code !== NO_CALL) void callIfStill('call', [room, code]).catch(() => undefined)
      const calls = await nextCalls
      status(null)
      return calls
    },
    watchCalls(step, onCall) {
      if (solo) return () => undefined
      let stop = false
      const heard = new Set<number>()
      void (async () => {
        while (!stop) {
          try {
            const r = await readRoom()
            if (r.step !== step) break
            r.calls.forEach((c, s) => {
              if (s === seat || heard.has(s) || !(humans & (1 << s)) || c > 1) return
              heard.add(s)
              onCall({ seat: s, side: c as Side })
            })
          } catch {
            // A slow node; try again.
          }
          await wait(2500)
        }
      })()
      return () => {
        stop = true
      }
    },
    async jump(step, side): Promise<StepResult> {
      let mined: Receipt | null = null
      if (side !== null && step !== jumpedAt) {
        const both = await (sealed ?? (seal(), sealed!))
        const early = (await ready?.catch(() => undefined))?.[side]
        mined = await call('jump', jumpArgs(both[side]), on, early).catch(async (e) => {
          // In a room the turn timer may have resolved this step without you: carry on with the others.
          const r = solo ? null : await readRoom()
          if (r && (r.step > step || r.stage !== 1)) return null
          throw e
        })
        if (step + 1 < STEPS) seal()
      } else if (step > 0 && !(humans & alive)) {
        // Nobody left to jump: post the last result, and the contract crosses the bots.
        await revealLast(step - 1)
      }
      myCall = NO_CALL
      ready = null

      status(WAIT.glass)
      // Alone, your own jump lands the step, so its receipt already holds the result.
      const { handle: h, block } = (mined && pendingIn(mined, step)) || (await pendingOf(step))
      if (!solo) humans = (await readRoom(block)).humanMask
      return land(step, h, block)
    },
    async finish() {
      // Everyone fell before the last step: post that result, and the contract opens the bluffs.
      if (!finalClear && alive === 0) {
        status('Revealing the imposters…')
        await revealLast(lastStep)
        const h = await view<Hex>('cheatsHandle', [room])
        const pub = await revealFor(w, [h])
        status(null)
        finalClear = { clear: pub.abiEncodedClearValues, proof: pub.decryptionProof, cheats: num(pub.clearValues[h as `0x${string}`]) }
      }
      if (!finalClear) throw new Error('The match ended early.')
      const { clear, proof, cheats } = finalClear
      // The contract's verdict: hidden bluffs (and bots' lies), plus every public call that turned
      // out wrong. Earlier steps' wrong calls are already on-chain; the last step's are judged here.
      const [wrong, r] = await Promise.all([view<number>('wrongCalls', [room]), readRoom()])
      let mask = cheats | Number(wrong)
      r.calls.forEach((c, s) => {
        if (c <= 1 && c !== lastSafe) mask |= 1 << s
      })
      // Already settled by someone else: the contract's word is final.
      if (r.stage === 3) mask = r.imposters
      mask &= 0x0f
      const imposters = players.flatMap((p) => (mask & (1 << p.seat) ? [p.seat] : []))
      const survivors = players.flatMap((p) => (alive & (1 << p.seat) ? [p.seat] : []))
      // The end screen goes up now; the proof is checked on-chain behind it. In a room, whoever is first settles.
      engine.settled = (async () => {
        if ((await readRoom()).stage === 3) return ''
        const r = await send(w, contract, 'finish', [room, clear, proof], quiet).catch(async (e) => {
          if ((await readRoom()).stage === 3) return null
          throw e
        })
        return r?.transactionHash ?? ''
      })()
      engine.settled.catch(() => undefined)
      return { imposters, survivors, winner: winner(survivors, imposters) }
    },
  }
  return engine
}

function roomFrom(r: Receipt): bigint {
  for (const log of r.logs) {
    try {
      const e = decodeEventLog({ abi, data: log.data, topics: log.topics })
      if (e.eventName === 'RoomCreated') return (e.args as unknown as { room: bigint }).room
    } catch {
      // Not one of ours.
    }
  }
  throw new Error('The room was not opened.')
}
