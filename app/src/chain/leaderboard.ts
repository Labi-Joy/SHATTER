import { deploymentOf, NETWORKS, type Net } from './networks'

const JOINED = '0xd7012949087694262b79936dc8bd8cd0631709e0eb2ec840460c3fe1f5de7d24'
const FINISHED = '0x30e9f3c0461c076ae79de9732edaecaf1ef1444e01c977a564ae56da8b5091da'
const LEFT = '0x50662098da35346feb49af93816100c636f64929d49701e19c693548ae542711'

export interface Standing {
  address: string
  matches: number
  wins: number
  crossed: number
  imposterWins: number
  rating: number
}

/** Survival rating: 1000 to start, +30 a win, +10 a crossing, +5 a match played. */
export const ratingOf = (s: Omit<Standing, 'rating' | 'address'>) => 1000 + 30 * s.wins + 10 * s.crossed + 5 * s.matches

type Log = { topics: string[]; data: string }

/** Public nodes cap a log search at 10,000 blocks, so the history is read in chunks. */
const SPAN = 9_000
const PARALLEL = 4

async function rpc<T>(net: Net, method: string, params: unknown[]): Promise<T> {
  let last: unknown
  for (const url of NETWORKS[net].rpcs) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
      const body = (await res.json()) as { result?: T; error?: { message: string } }
      if (body.result !== undefined) return body.result
      last = new Error(body.error?.message ?? 'No result')
    } catch (e) {
      last = e
    }
  }
  throw last
}

const hex = (n: number) => '0x' + n.toString(16)

/** Joined and Finished logs from the deploy block on; what was read before is kept on this device. */
async function logs(net: Net): Promise<Log[]> {
  const d = deploymentOf(net)!
  const key = `shatter:logs:${net}:${d.address}`
  let cache: { to: number; logs: Log[] } = { to: d.block - 1, logs: [] }
  try {
    cache = JSON.parse(localStorage.getItem(key) ?? '') as typeof cache
  } catch {
    // Nothing read yet.
  }
  // A few blocks back, so a lagging node can't make us skip logs it hasn't indexed yet.
  const head = Number(await rpc<string>(net, 'eth_blockNumber', [])) - 5
  const ranges: [number, number][] = []
  for (let from = cache.to + 1; from <= head; from += SPAN) ranges.push([from, Math.min(from + SPAN - 1, head)])
  const found: Log[][] = []
  for (let i = 0; i < ranges.length; i += PARALLEL)
    found.push(
      ...(await Promise.all(
        ranges.slice(i, i + PARALLEL).map(([from, to]) =>
          rpc<Log[]>(net, 'eth_getLogs', [{ address: d.address, topics: [[JOINED, LEFT, FINISHED]], fromBlock: hex(from), toBlock: hex(to) }]),
        ),
      )),
    )
  const all = [...cache.logs, ...found.flat().map((l) => ({ topics: l.topics, data: l.data }))]
  try {
    localStorage.setItem(key, JSON.stringify({ to: head, logs: all }))
  } catch {
    // Storage full: read again next time.
  }
  return all
}

const word = (data: string, i: number) => Number(BigInt('0x' + data.slice(2 + i * 64, 2 + (i + 1) * 64)))

/**
 * Every settled match on the contract, folded into one standing per wallet.
 * Rules match the contract: whoever bluffed or lied is an imposter, and the imposters who cross win
 * if at most one honest player crosses with them; otherwise the honest players who crossed win.
 */
export async function leaderboard(net: Net): Promise<Standing[]> {
  if (!deploymentOf(net)) return []
  const all = await logs(net)
  const finished = all.filter((l) => l.topics[0] === FINISHED)
  // Who holds each seat, in log order: a player who left gave the seat to a bot (or to the next host).
  const seats = new Map<string, Map<number, string>>()
  for (const l of all) {
    if (l.topics[0] !== JOINED && l.topics[0] !== LEFT) continue
    const room = l.topics[1]
    const seat = word(l.data, 0)
    if (!seats.has(room)) seats.set(room, new Map())
    if (l.topics[0] === JOINED) seats.get(room)!.set(seat, '0x' + l.topics[2].slice(26))
    else seats.get(room)!.delete(seat)
  }
  const table = new Map<string, Omit<Standing, 'rating'>>()
  for (const l of finished) {
    const room = l.topics[1]
    const imposters = word(l.data, 0)
    const winner = word(l.data, 1)
    const survivors = word(l.data, 2)
    for (const [seat, address] of seats.get(room) ?? []) {
      const s = table.get(address) ?? { address, matches: 0, wins: 0, crossed: 0, imposterWins: 0 }
      const alive = (survivors & (1 << seat)) !== 0
      const cheated = (imposters & (1 << seat)) !== 0
      const won = alive && (winner === 2 ? cheated : winner === 1 && !cheated)
      s.matches++
      if (alive) s.crossed++
      if (won) s.wins++
      if (won && cheated) s.imposterWins++
      table.set(address, s)
    }
  }
  return [...table.values()].map((s) => ({ ...s, rating: ratingOf(s) })).sort((a, b) => b.rating - a.rating)
}
