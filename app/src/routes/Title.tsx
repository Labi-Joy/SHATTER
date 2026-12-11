import { Settings as SettingsIcon, Volume2, VolumeX, Wallet } from 'lucide-react'
import { motion } from 'motion/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/Button'
import { CoinIcon } from '../components/icons'
import { Logo } from '../components/Logo'
import { TabBar } from '../components/TabBar'
import { deploymentOf, NETWORKS } from '../chain/networks'
import { tinyAddress, useSession } from '../chain/session'
import { roomsOpened } from '../chain/stats'
import { useGame } from '../game/store'
import { SettingsSheet } from '../settings/SettingsSheet'
import { setSetting, useSettings } from '../settings/store'

const ChainSheet = lazy(() => import('../chain/ChainSheet').then((m) => ({ default: m.ChainSheet })))
const ease = [0.23, 1, 0.32, 1] as const

/** The lobby, laid out like the reference: wallet and coins up top, the logo, one stat, PLAY, the tabs. */
export function Title() {
  const nav = useNavigate()
  const muted = useSettings((s) => s.muted)
  const tutorialDone = useGame((s) => s.progress.tutorialDone)
  const coins = useGame((s) => s.progress.coins)
  const { address, mode, setMode, net } = useSession()
  const [sheet, setSheet] = useState<null | 'settings' | 'chain'>(null)
  const [rooms, setRooms] = useState<number | null>(null)
  const onChain = !!deploymentOf(net)

  useEffect(() => {
    void roomsOpened(net).then(setRooms)
  }, [net])

  // On-chain with a sponsored wallet: deal the next bridge now, so PLAY starts at once.
  const kind = useSession((s) => s.kind)
  const name = useGame((s) => s.progress.name)
  useEffect(() => {
    if (mode !== 'chain' || kind !== 'game' || !tutorialDone || !onChain) return
    const t = setTimeout(async () => {
      const [{ useChain }, { predeal }] = await Promise.all([import('../chain/store'), import('../chain/predeal')])
      if (!useChain.getState().wallet) await useChain.getState().connect('game')
      const w = useChain.getState().wallet
      if (w && w.net === net) predeal(w, name || 'You')
    }, 600)
    return () => clearTimeout(t)
  }, [mode, kind, net, tutorialDone, onChain, name])

  const play = () => {
    if (!tutorialDone) return nav('/match?mode=tutorial')
    if (mode === 'chain') return address ? nav('/match?mode=chain') : setSheet('chain')
    nav('/match')
  }

  return (
    <div className="screen z-10 flex flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex w-full max-w-md items-center gap-2">
        {onChain && tutorialDone && (
          <button onClick={() => setSheet('chain')} className="hud hud-sm num flex h-11 shrink-0 items-center gap-2 px-3 font-semibold whitespace-nowrap [--fill:#08161b]">
            {address ? tinyAddress(address) : 'Connect'}
            <Wallet className="size-4 shrink-0 text-glass" />
          </button>
        )}
        <span className="flex-1" />
        <span className="hud hud-sm hud-dim num flex h-11 shrink-0 items-center gap-2 px-3 font-semibold whitespace-nowrap [--fill:#0c1117]" aria-label={`${coins} coins`}>
          {coins.toLocaleString()} <CoinIcon className="size-5 text-gold" />
        </span>
        <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => setSetting('muted', !muted)} className="hud hud-sm hud-dim grid size-11 place-items-center text-frost-dim [--fill:#0c1117]">
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <button aria-label="Settings" onClick={() => setSheet('settings')} className="hud hud-sm hud-dim grid size-11 place-items-center text-frost-dim [--fill:#0c1117]">
          <SettingsIcon className="size-5" />
        </button>
      </div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-[7dvh] text-center">
        <Logo className="text-[clamp(5rem,26vw,9.5rem)]" />
        <p className="over-world mx-auto mt-2 max-w-xs text-lg text-frost-dim">Cross the glass together. Anyone can lie to you.</p>
      </motion.div>

      <div className="flex-1" />

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.45, ease }} className="mx-auto flex w-full max-w-md flex-col gap-3">
        {tutorialDone && onChain && (
          <div className="panel px-5 py-4 text-center [--fill:rgb(8_20_25/0.92)]">
            <div className="title text-lg text-frost-dim">Rooms opened on {NETWORKS[net].short}</div>
            <div className="title num text-[2.8rem] leading-none text-frost">{rooms === null ? '–' : rooms.toLocaleString()}</div>
            <div className="mt-1 text-sm text-frost-faint">Every layout encrypted with Zama FHE. Nobody can read it, not even us.</div>
          </div>
        )}

        {tutorialDone && onChain && (
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Where to play">
            {(['practice', 'chain'] as const).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`hud hud-sm title h-11 text-base ${mode === m ? '[--fill:#0b3a41] text-glass' : 'hud-dim [--fill:#0c1117] text-frost-dim'}`}
              >
                {m === 'practice' ? 'Practice' : 'On-chain'}
              </button>
            ))}
          </div>
        )}

        {!tutorialDone && <p className="over-world text-center text-frost-dim">Your first crossing is guided.</p>}
        <Button kind="primary" size="xl" glow onClick={play}>
          Play
        </Button>
        {tutorialDone && onChain && mode === 'chain' && (
          <Button onClick={() => nav('/room')} className="title text-lg">
            Play with friends
          </Button>
        )}
        {tutorialDone ? (
          <div className="mt-1">
            <TabBar />
          </div>
        ) : (
          <Button kind="ghost" onClick={() => nav('/how')}>
            How to play
          </Button>
        )}
      </motion.div>

      {sheet && (
        <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
          {sheet === 'settings' ? (
            <SettingsSheet onClose={() => setSheet(null)} />
          ) : (
            <Suspense fallback={null}>
              <ChainSheet onClose={() => setSheet(null)} />
            </Suspense>
          )}
        </div>
      )}
    </div>
  )
}
