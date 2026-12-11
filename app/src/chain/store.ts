import { formatEther } from 'viem'
import { create } from 'zustand'
import { deploymentOf } from './networks'
import { useSession } from './session'
import { createPasskey, PasskeyError, signInWithPasskey } from './passkey'
import { gameWallet, ownWallet, setGameKey, type Kind, type Wallet } from './wallet'

interface ChainState {
  wallet?: Wallet
  /** Unlocks the game wallet with a passkey: a new one, or one made on another device. */
  passkey(how: 'create' | 'signin', name: string): Promise<boolean>
  balance?: string
  connecting: boolean
  error?: string
  connect(kind: Kind): Promise<boolean>
  disconnect(): void
}

export const chainReady = () => !!deploymentOf(useSession.getState().net)

export const useChain = create<ChainState>((set, get) => ({
  connecting: false,
  async passkey(how, name) {
    set({ connecting: true, error: undefined })
    try {
      const { key } = how === 'create' ? await createPasskey(name) : await signInWithPasskey()
      setGameKey(key)
      const ok = await get().connect('game')
      if (ok) useSession.getState().remember(get().wallet!.address, 'game', true)
      return ok
    } catch (e) {
      const problem = e instanceof PasskeyError ? e.problem : 'failed'
      set({ connecting: false, error: problem === 'cancelled' ? undefined : (e as Error).message })
      return false
    }
  },
  async connect(kind) {
    set({ connecting: true, error: undefined })
    try {
      const net = useSession.getState().net
      const wallet = kind === 'game' ? gameWallet(net) : await ownWallet(net)
      set({ wallet, connecting: false })
      const s = useSession.getState()
      s.remember(wallet.address, kind, s.passkey && s.address === wallet.address)
      wallet.pub
        .getBalance({ address: wallet.address })
        .then((b) => set({ balance: formatEther(b) }))
        .catch(() => undefined)
      return true
    } catch (e) {
      set({ connecting: false, error: (e as Error).message })
      return false
    }
  },
  disconnect() {
    set({ wallet: undefined, balance: undefined })
    useSession.getState().remember(undefined)
  },
}))
