import { create } from 'zustand'
import { defaultNet, deployedNets, type Net } from './networks'

/** What the lobby shows about the wallet, without loading any chain code. */
interface Session {
  address?: string
  kind?: 'game' | 'own'
  /** The game wallet came from a passkey, so it follows the player to other devices. */
  passkey: boolean
  mode: 'practice' | 'chain'
  net: Net
  setNet(n: Net): void
  setMode(m: 'practice' | 'chain'): void
  remember(address: string | undefined, kind?: 'game' | 'own', passkey?: boolean): void
}

const read = (k: string) => {
  try {
    return localStorage.getItem(k) ?? undefined
  } catch {
    return undefined
  }
}
const write = (k: string, v?: string) => {
  try {
    if (v === undefined) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {
    // Private mode.
  }
}

export const useSession = create<Session>((set) => ({
  address: read('shatter:wallet'),
  kind: read('shatter:walletKind') as Session['kind'],
  passkey: read('shatter:passkey') === '1',
  mode: read('shatter:mode') === 'chain' ? 'chain' : 'practice',
  net: deployedNets().includes(read('shatter:net') as Net) ? (read('shatter:net') as Net) : defaultNet(),
  setNet(net) {
    write('shatter:net', net)
    set({ net })
  },
  setMode(mode) {
    write('shatter:mode', mode)
    set({ mode })
  },
  remember(address, kind, passkey = false) {
    write('shatter:wallet', address)
    write('shatter:walletKind', kind)
    write('shatter:passkey', passkey ? '1' : undefined)
    set({ address, kind, passkey })
  },
}))

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
/** For tight spots like the lobby's top bar on a phone. */
export const tinyAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-3)}`
