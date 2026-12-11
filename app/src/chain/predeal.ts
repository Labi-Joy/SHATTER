import type { Engine } from '../game/engine'
import { createChainEngine } from './engine'
import type { Net } from './networks'
import { readRoom, STAGE } from './rooms'
import type { Wallet } from './wallet'

/**
 * A solo bridge dealt in the background while the player is still in the lobby, so PLAY is instant.
 * The bridge is remembered per wallet and reused until it's played, so lobby visits never pile up
 * abandoned rooms on-chain.
 */
let ready: { net: Net; address: string; engine: Promise<Engine> } | null = null
let listener: (line: string | null) => void = () => undefined

/** Where the engine's status lines go; the match screen takes them over when it starts. */
export const statusTo = (f: (line: string | null) => void) => {
  listener = f
}

const key = (w: Wallet) => `shatter:dealt:${w.net}:${w.address.toLowerCase()}`

/** The bridge dealt earlier for this wallet, if nobody has played a step on it yet. */
async function unplayed(w: Wallet): Promise<bigint | null> {
  const id = localStorage.getItem(key(w))
  if (!id) return null
  const r = await readRoom(w, BigInt(id)).catch(() => null)
  return r && r.stage === STAGE.Playing && r.step === 0 && r.jumpedMask === 0 && r.humanMask === 1 ? BigInt(id) : null
}

function deal(w: Wallet, name: string): Promise<Engine> {
  const status = (line: string | null) => listener(line)
  return (async () => {
    const id = await unplayed(w)
    const engine = await createChainEngine(w, name, status, id === null ? {} : { room: id })
    localStorage.setItem(key(w), String(engine.room))
    return engine
  })()
}

export function predeal(w: Wallet, name: string) {
  if (w.kind !== 'game') return
  if (ready && ready.net === w.net && ready.address === w.address) return
  const engine = deal(w, name)
  engine.catch(() => {
    if (ready?.engine === engine) ready = null
  })
  ready = { net: w.net, address: w.address, engine }
}

/** The dealt bridge if there is one for this wallet, else one dealt now. Each engine is used once. */
export function takeEngine(w: Wallet, name: string): Promise<Engine> {
  const r = ready
  ready = null
  if (r && r.net === w.net && r.address === w.address) return r.engine
  return deal(w, name)
}
