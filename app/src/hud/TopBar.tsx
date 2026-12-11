import { Menu, Timer, UserRound } from 'lucide-react'
import { CoinIcon } from '../components/icons'
import { useLayoutEffect, useRef } from 'react'
import { alive } from '../game/rules'
import { stepsOfPair } from '../game/rules'
import { useGame } from '../game/store'
import { STEPS } from '../game/types'
import { useCountdown } from './useCountdown'

/** Status bar. Publishes its height as --hud-top so sheets never slide under it. */
export function TopBar({ onMenu }: { onMenu: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const step = useGame((s) => s.step)
  const phase = useGame((s) => s.phase)
  const players = useGame((s) => s.players)
  const log = useGame((s) => s.log)
  const pair = useGame((s) => s.know?.pair ?? -1)
  const deadline = useGame((s) => s.deadline)
  const left = useCountdown(deadline)
  const living = alive(log, players.length)
  const resolved = log.filter((e) => e.kind === 'step').length
  const mine: number[] = pair >= 0 ? stepsOfPair(pair) : []

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--hud-top', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const coins = useGame((s) => s.progress.coins)
  const clock = left !== null ? `00:${String(left).padStart(2, '0')}` : phase === 'ended' ? 'Done' : phase === 'reveal' || phase === 'idle' ? 'Ready' : `Step ${step + 1}/${STEPS}`

  return (
    <div ref={ref} className="pointer-events-auto fixed inset-x-0 top-0 z-20 bg-gradient-to-b from-void from-75% to-transparent px-3 pt-[max(0.6rem,env(safe-area-inset-top))] pb-5">
      <div className="mx-auto flex max-w-lg items-center gap-2">
        <button aria-label="Menu" onClick={onMenu} className="hud hud-sm hud-dim grid size-11 shrink-0 place-items-center text-frost-dim [--fill:#0c1117] hover:text-frost">
          <Menu className="size-5" />
        </button>
        <span className="hud hud-sm num flex h-11 items-center gap-1.5 px-3 font-semibold [--fill:#08161b]" aria-label={`${living.length} of ${players.length} alive`}>
          <UserRound className="size-4 text-glass" /> {players.length ? living.length : 4}/{players.length || 4}
        </span>
        <span className={`hud hud-sm title num flex h-11 flex-1 items-center justify-center px-3 text-xl ${left !== null && left <= 3 ? 'hud-red [--fill:#3b0a12] text-white' : '[--fill:#08161b]'}`}>
          {left !== null && <Timer className="mr-1.5 size-4 text-glass" />}
          {clock}
        </span>
        <span className="hud hud-sm num flex h-11 items-center gap-1.5 px-3 font-semibold [--fill:#08161b]" aria-label={`${coins} coins`}>
          <CoinIcon className="size-5 text-gold" /> {coins.toLocaleString()}
        </span>
      </div>
      <div className="mx-auto mt-2 flex max-w-lg gap-1 px-1" aria-label={`${resolved} of ${STEPS} steps crossed`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 ${i < resolved ? 'bg-glass' : i === step && phase !== 'reveal' ? 'bg-frost/60' : 'bg-white/[0.12]'} ${mine.includes(i) ? 'outline outline-1 outline-offset-1 outline-safe' : ''}`}
          />
        ))}
      </div>
    </div>
  )
}
