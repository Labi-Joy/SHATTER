import { decodeEventLog, type Address, type Hex } from 'viem'
import { shatterOn } from './engine'
import { NETWORKS, deploymentOf, type Net } from './networks'
import { abi, friendly, send, type OnPhase } from './tx'
import { publicClient, type Wallet } from './wallet'

export const STAGE = { Lobby: 0, Playing: 1, Revealing: 2, Done: 3 } as const

export interface RoomView {
  stage: number
  step: number
  aliveMask: number
  humanMask: number
  jumpedMask: number
  deadline: number
  players: Address[]
  calls: number[]
}

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
export const isEmptySeat = (a: string) => a.toLowerCase() === ZERO_ADDRESS

export async function readRoom(w: Pick<Wallet, 'pub' | 'net'>, id: bigint, blockNumber?: bigint): Promise<RoomView> {
  const r = (await w.pub.readContract({ address: shatterOn(w)!, abi, functionName: 'room', args: [id], ...(blockNumber ? { blockNumber } : {}) })) as readonly unknown[]
  return {
    stage: Number(r[0]),
    step: Number(r[1]),
    aliveMask: Number(r[2]),
    humanMask: Number(r[3]),
    jumpedMask: Number(r[4]),
    deadline: Number(r[5]),
    players: [...(r[6] as Address[])],
    calls: [...(r[7] as readonly number[])].map(Number),
  }
}

const quiet: OnPhase = () => undefined
const run = (w: Wallet, fn: string, args: unknown[]) =>
  send(w, shatterOn(w)!, fn, args, quiet).catch((e) => {
    throw new Error(friendly(e))
  })

export async function createRoom(w: Wallet): Promise<bigint> {
  const r = await run(w, 'createRoom', [])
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

export const joinRoom = (w: Wallet, id: bigint) => run(w, 'join', [id]).then((r) => r.transactionHash as Hex)
export const leaveRoom = (w: Wallet, id: bigint) => run(w, 'leave', [id]).then((r) => r.transactionHash as Hex)
export const startRoom = (w: Wallet, id: bigint) => run(w, 'start', [id]).then((r) => r.transactionHash as Hex)
/** Your seat, while you still hold it (leaving mid-match hands it to a bot). */
export const seatOf = (room: RoomView, address: string) => room.players.findIndex((p, s) => p.toLowerCase() === address.toLowerCase() && (room.stage === STAGE.Lobby || room.humanMask & (1 << s)))

export interface OpenRoom {
  id: bigint
  host: Address
  players: Address[]
  free: number
  /** Seconds since the room was opened, from its block. */
  age: number
}

/** How far back to look for lobbies: inside public nodes' 10,000-block log limit, and old lobbies are usually abandoned. */
const LOOKBACK = 9_000n
/** Lobbies older than this are hidden: their host has most likely left. */
const STALE_SECONDS = 30 * 60

/** Rooms opened recently on the network, newest first, with their current state. */
async function recentRooms(net: Net): Promise<(OpenRoom & { stage: number; humanMask: number })[]> {
  const d = deploymentOf(net)
  if (!d) return []
  const address = d.address as Address
  const pub = publicClient(net)
  const head = await pub.getBlockNumber()
  const from = head > LOOKBACK ? head - LOOKBACK : 0n
  const created = (await pub.getContractEvents({ address, abi, eventName: 'RoomCreated', fromBlock: from > BigInt(d.block) ? from : BigInt(d.block) })) as unknown as {
    args: { room: bigint }
    blockNumber: bigint
  }[]
  const recent = created.filter((e) => Number(head - e.blockNumber) * NETWORKS[net].blockSeconds < STALE_SECONDS).reverse()
  if (!recent.length) return []
  const views = await pub.multicall({ contracts: recent.map((e) => ({ address, abi, functionName: 'room', args: [e.args.room] })), allowFailure: true })
  return recent.flatMap((e, i) => {
    const v = views[i]
    if (v.status !== 'success') return []
    const r = v.result as readonly unknown[]
    const players = [...(r[6] as Address[])]
    if (isEmptySeat(players[0])) return []
    const age = Number(head - e.blockNumber) * NETWORKS[net].blockSeconds
    return [{ id: e.args.room, host: players[0], players, free: players.filter(isEmptySeat).length, age, stage: Number(r[0]), humanMask: Number(r[3]) }]
  })
}

/** Rooms waiting for players right now, newest first. Read-only: no wallet needed to browse. */
export async function openRooms(net: Net, me?: string): Promise<{ open: OpenRoom[]; mine: OpenRoom[] }> {
  const all = await recentRooms(net)
  const seated = (r: (typeof all)[number]) => !!me && r.players.some((p, s) => p.toLowerCase() === me.toLowerCase() && r.humanMask & (1 << s))
  return {
    open: all.filter((r) => r.stage === STAGE.Lobby && r.free > 0),
    // Matches with friends you're still seated in, so a closed tab or a dropped phone can come back.
    // Solo bridges never show here: the lobby reuses an unplayed one by itself.
    mine: all.filter((r) => (r.stage === STAGE.Playing || r.stage === STAGE.Revealing) && seated(r) && r.players.filter((p) => !isEmptySeat(p)).length > 1),
  }
}
