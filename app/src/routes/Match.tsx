import { DoorOpen, HelpCircle, Loader2, Play, Settings as SettingsIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button'
import { RowButton } from '../components/RowButton'
import { Sheet } from '../components/Sheet'
import { startWind, stopWind } from '../fx/audio'
import { answer, quitMatch, startMatch, waitingFor } from '../game/match'
import { useGame } from '../game/store'
import { BoardSheet } from '../hud/BoardSheet'
import { Guide, tutorialStep } from '../hud/Guide'
import { saveProgress } from '../game/progress'
import { TUTORIAL, TUTORIAL_NAMES } from '../game/tutorial'
import { EndScreen } from '../hud/EndScreen'
import { CallSheet, JumpSheet, ResolveSheet, RevealSheet, ShoutSheet, SpectateSheet } from '../hud/Panels'
import { TopBar } from '../hud/TopBar'
import { Shattered } from '../hud/Shattered'
import { useMatchView } from '../hud/useMatch'
import { SettingsSheet } from '../settings/SettingsSheet'
import { useSettings } from '../settings/store'
import { useSession } from '../chain/session'

type Overlay = null | 'board' | 'menu' | 'settings'

export function Match() {
  const nav = useNavigate()
  const v = useMatchView()
  const [overlay, setOverlay] = useState<Overlay>(null)
  const timers = useSettings((s) => s.timers)
  const [params] = useSearchParams()
  const [guided, setGuided] = useState(params.get('mode') === 'tutorial')
  const roomId = params.get('mode') === 'room' ? params.get('id') : null
  const onChain = params.get('mode') === 'chain' || roomId !== null

  const startChain = () =>
    startMatch({
      mode: 'chain',
      // Solo waits for you; with friends the usual turn timers keep everyone moving.
      pace: { shout: 250, resolve: 1900, timers: roomId !== null },
      makeEngine: async () => {
        const [{ createChainEngine }, { useChain }, { takeEngine, statusTo }] = await Promise.all([import('../chain/engine'), import('../chain/store'), import('../chain/predeal')])
        statusTo((status) => useGame.setState({ status }))
        // A returning game wallet reconnects by itself; an own wallet must be picked again.
        if (!useChain.getState().wallet && useSession.getState().kind === 'game') await useChain.getState().connect('game')
        const w = useChain.getState().wallet
        if (!w) throw new Error('Connect a wallet first.')
        const name = useGame.getState().progress.name || 'You'
        if (roomId) return createChainEngine(w, name, (status) => useGame.setState({ status }), { room: BigInt(roomId) })
        return takeEngine(w, name)
      },
    })

  useEffect(() => {
    if (useGame.getState().phase !== 'idle') return
    // Next tick: React's dev double-mount cancels the first start before it opens a room on-chain.
    const t = setTimeout(begin, 0)
    startWind()
    return () => {
      clearTimeout(t)
      stopWind()
      quitMatch()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function begin() {
    if (guided) void startMatch({ ...TUTORIAL, names: TUTORIAL_NAMES, mode: 'tutorial', pace: { shout: 800, resolve: 2600, timers: false } })
    else if (onChain) void startChain()
    else void startMatch({ pace: { shout: 650, resolve: 2600, timers } })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverlay((o) => (o ? null : 'menu'))
      if (overlay) return
      const w = waitingFor()
      if (e.key === 'b') setOverlay('board')
      if ((w === 'call' || w === 'jump') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) answer(w, e.key === 'ArrowLeft' ? 0 : 1)
      if (w === 'call' && e.key === 'q') answer('call', null)
      if (w === 'reveal' && e.key === 'Enter') answer('reveal', 'ok')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overlay])

  const skipTutorial = () => {
    setGuided(false)
    const progress = { ...useGame.getState().progress, tutorialDone: true }
    saveProgress(progress)
    useGame.setState({ progress })
  }

  const again = () => {
    setOverlay(null)
    // Moving on from the guided crossing (even after falling in it) counts as having done it.
    if (guided) skipTutorial()
    setGuided(false)
    if (roomId) return nav('/room', { replace: true })
    if (onChain) return void startChain()
    nav('/match', { replace: true })
    void startMatch({ pace: { shout: 650, resolve: 2600, timers } })
  }

  /** In a room your seat goes to a bot on-chain, so the others aren't left waiting for you. */
  const leave = () => {
    if (roomId && v.youAlive && v.phase !== 'ended')
      void import('../chain/rooms').then(async ({ leaveRoom }) => {
        const w = (await import('../chain/store')).useChain.getState().wallet
        if (w) await leaveRoom(w, BigInt(roomId)).catch(() => undefined)
      })
    nav('/')
  }

  const sheet = (() => {
    if (overlay === 'board') return <BoardSheet onClose={() => setOverlay(null)} />
    if (overlay === 'settings') return <SettingsSheet onClose={() => setOverlay('menu')} />
    if (overlay === 'menu')
      return (
        <Sheet title="Paused" onBack={() => setOverlay(null)}>
          <div className="flex flex-col gap-2">
            <RowButton icon={<Play className="size-5" />} title="Resume" onClick={() => setOverlay(null)} />
            <RowButton icon={<HelpCircle className="size-5" />} title="How to play" detail="The rules in one minute." onClick={() => nav('/how')} />
            <RowButton icon={<SettingsIcon className="size-5" />} title="Settings" onClick={() => setOverlay('settings')} />
            <RowButton
              icon={<DoorOpen className="size-5" />}
              title="Leave the match"
              detail={roomId && v.youAlive && v.phase !== 'ended' ? 'A bot takes your seat. It counts as a loss.' : v.phase === 'ended' || v.mode === 'tutorial' ? 'Back to the lobby.' : 'It counts as a loss.'}
              onClick={leave}
            />
          </div>
        </Sheet>
      )
    if (v.error)
      return (
        <Sheet title="The bridge went quiet" subtitle={v.error}>
          <div className="grid grid-cols-2 gap-2">
            <Button kind="primary" onClick={again}>Try again</Button>
            <Button kind="ghost" onClick={() => nav('/')}>Home</Button>
          </div>
        </Sheet>
      )
    if (v.phase === 'reveal' && v.know) return <RevealSheet v={v} />
    // Before the bridge is dealt there are no players yet, so nobody is "out".
    if (v.players.length && !v.youAlive && v.phase !== 'idle' && v.phase !== 'ended' && v.phase !== 'resolve') return <SpectateSheet v={v} />
    if (v.phase === 'call') return <CallSheet v={v} onBoard={() => setOverlay('board')} />
    if (v.phase === 'shout') return <ShoutSheet v={v} />
    if (v.phase === 'jump') return <JumpSheet v={v} onBoard={() => setOverlay('board')} />
    if (v.phase === 'resolve') return <ResolveSheet v={v} />
    return null
  })()

  const key = overlay ?? `${v.phase}-${v.step}`

  return (
    <div className="pointer-events-none screen z-10">
      <TopBar onMenu={() => setOverlay('menu')} />
      {guided && !overlay && <Guide step={tutorialStep(useGame.getState())} onSkip={skipTutorial} />}
      <Shattered onNext={again} />
      {v.phase === 'ended' && !overlay && <EndScreen onAgain={again} onHome={() => nav('/')} onBoard={() => setOverlay('board')} />}
      <div className="absolute inset-x-0 bottom-0 px-3 pb-3">
        <AnimatePresence mode="wait">
          {sheet && (
            <motion.div key={key} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}>
              {sheet}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {v.status && v.phase !== 'jump' && v.phase !== 'shout' && (
        <p className="absolute inset-x-0 top-[calc(var(--hud-top,4rem)+0.25rem)] flex justify-center px-4">
          <span className="cut flex items-center gap-2 bg-panel px-3 py-2 text-frost-dim">
            <Loader2 className="size-4 animate-spin text-glass" /> {v.status}
          </span>
        </p>
      )}
    </div>
  )
}
