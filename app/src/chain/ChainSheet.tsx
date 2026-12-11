import { Fingerprint, Fuel, KeyRound, Lock, Wallet as WalletIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '../components/Button'
import { RowButton } from '../components/RowButton'
import { Sheet } from '../components/Sheet'
import { useGame } from '../game/store'
import { passkeysAvailable } from './passkey'
import { deployedNets, NETWORKS } from './networks'
import { shortAddress, useSession } from './session'
import { useChain } from './store'
import { CHAINS } from './wallet'

/** Picks a network and a wallet, then starts a match on-chain. A passkey is the default: it follows you to any device. */
/** `done` replaces the start button, for screens that only need a wallet (like rooms). */
export function ChainSheet({ onClose, done }: { onClose: () => void; done?: string }) {
  const nav = useNavigate()
  const { wallet, connecting, error, connect, disconnect, balance, passkey } = useChain()
  const remembered = useSession()
  const name = useGame((s) => s.progress.name) || 'Player'
  const canPasskey = passkeysAvailable()
  const start = () => {
    useSession.getState().setMode('chain')
    nav('/match?mode=chain')
  }
  const label = wallet?.kind === 'own' ? `Your wallet · ${balance ? `${Number(balance).toFixed(4)} ${CHAINS[remembered.net].nativeCurrency.symbol}` : NETWORKS[remembered.net].short}` : remembered.passkey ? 'Passkey wallet · gas on us' : 'This device · gas on us'

  return (
    <Sheet
      tall
      title="Play on-chain"
      subtitle="A real match on-chain. The bridge, your panes, every bluff and every jump are encrypted with Zama FHEVM."
      onBack={onClose}
      footer={
        <Button kind="primary" size="lg" glow disabled={!wallet} onClick={done ? onClose : start} className="title w-full text-xl">
          {done ?? 'Start on-chain match'}
        </Button>
      }
    >
      <div className="flex flex-col gap-2.5">
        {deployedNets().length > 1 && (
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Network">
            {deployedNets().map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={remembered.net === n}
                onClick={() => {
                  if (remembered.net === n) return
                  remembered.setNet(n)
                  // Same key on every chain: reconnect the same wallet on the new network.
                  if (wallet?.kind === 'game') void connect('game')
                  else if (wallet) disconnect()
                }}
                className={`hud hud-sm flex flex-col items-start px-3 py-2 text-left ${remembered.net === n ? '[--fill:#0b3a41]' : 'hud-dim [--fill:#0c1117]'}`}
              >
                <span className={`title text-base ${remembered.net === n ? 'text-glass' : 'text-frost'}`}>{NETWORKS[n].name}</span>
                <span className="text-xs text-frost-dim">{NETWORKS[n].note}</span>
              </button>
            ))}
          </div>
        )}
        {!wallet ? (
          <>
            {canPasskey && (
              <div className="hud flex flex-col gap-3 p-4 [--fill:#08202a]">
                <div className="flex items-center gap-3">
                  <Fingerprint className="size-7 shrink-0 text-glass" />
                  <div>
                    <div className="title text-lg">Passkey</div>
                    <div className="text-sm text-frost-dim">Face ID or fingerprint. Your wallet comes back on any device you use.</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button kind="accent" disabled={connecting} onClick={() => void passkey('create', name)}>
                    Create passkey
                  </Button>
                  <Button disabled={connecting} onClick={() => void passkey('signin', name)}>
                    I have one
                  </Button>
                </div>
              </div>
            )}
            <RowButton icon={<Fuel className="size-5" />} title="This device only" detail="No passkey. Gas is on us, but the wallet stays here." onClick={() => void connect('game')} disabled={connecting} />
            <RowButton icon={<WalletIcon className="size-5" />} title="Your own wallet" detail={`MetaMask or similar, on ${NETWORKS[remembered.net].short}. Pays its own gas.`} onClick={() => void connect('own')} disabled={connecting} />
          </>
        ) : (
          <div className="field flex items-center gap-3 px-4 py-3">
            <KeyRound className="size-5 shrink-0 text-glass" />
            <div className="min-w-0 flex-1">
              <div className="num font-semibold">{shortAddress(wallet.address)}</div>
              <div className="text-sm text-frost-dim">{label}</div>
            </div>
            <Button kind="ghost" onClick={disconnect}>
              Change
            </Button>
          </div>
        )}
        {error && <p className="text-[#ff7380]">{error}</p>}
        <p className="flex gap-2 text-sm text-frost-dim">
          <Lock className="mt-0.5 size-4 shrink-0" />
          Moves are signed in the background, with no pop-ups. Each step lands when the next block does.
        </p>
      </div>
    </Sheet>
  )
}
