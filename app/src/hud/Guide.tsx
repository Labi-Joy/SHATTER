import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { MatchState } from '../game/store'

export interface GuideStep {
  id: string
  text: string
  /** CSS selector of the control this step points at. */
  target?: string
}

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

const same = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height)

/**
 * One instruction at a time, pointing at a real control. The bubble sits above the
 * panel that holds the target, so it never covers the target or what the player reads.
 */
export function Guide({ step, onSkip }: { step: GuideStep | null; onSkip: () => void }) {
  const [hidden, setHidden] = useState<string | null>(null)
  const [target, setTarget] = useState<Rect | null>(null)
  const [floor, setFloor] = useState<number | null>(null)
  const last = useRef<{ t: Rect | null; f: number | null }>({ t: null, f: null })
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!step?.target) {
      setTarget(null)
      return
    }
    let id = 0
    const loop = () => {
      const el = document.querySelector(step.target!)
      const r = el?.getBoundingClientRect()
      const t = r && r.width ? { top: r.top, left: r.left, width: r.width, height: r.height } : null
      const panel = el?.closest('.panel')?.getBoundingClientRect()
      // Measured against this layer, which is 100dvh tall, so phone toolbars don't skew it.
      const f = panel ? (layer.current?.clientHeight ?? window.innerHeight) - panel.top + 12 : null
      if (!same(t, last.current.t)) setTarget(t)
      if (f !== last.current.f) setFloor(f)
      last.current = { t, f }
      id = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(id)
  }, [step?.target])

  if (!step || hidden === step.id) return null
  return (
    <div ref={layer} className="pointer-events-none screen z-40">
      {target && (
        <div
          className="absolute animate-pulse rounded-[8px] shadow-[0_0_0_3px_#f5c24c]"
          style={{ top: target.top - 4, left: target.left - 4, width: target.width + 8, height: target.height + 8 }}
        />
      )}
      <div
        className="pointer-events-auto absolute inset-x-3 mx-auto max-w-lg"
        style={floor !== null ? { bottom: floor } : { top: 'calc(var(--hud-top, 4rem) + 0.5rem)' }}
      >
        <div className="panel flex items-start gap-3 bg-[#1a1408] px-4 py-3 shadow-[inset_3px_0_0_#f5c24c]">
          <p className="flex-1 text-frost">{step.text}</p>
          <button aria-label="Hide this tip" onClick={() => setHidden(step.id)} className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center cut text-frost-dim hover:bg-white/[0.06]">
            <X className="size-4" />
          </button>
        </div>
        <button onClick={onSkip} className="mt-1 ml-auto block px-2 py-1 text-sm font-semibold text-frost-dim hover:text-frost">
          Skip tutorial
        </button>
      </div>
    </div>
  )
}

const sideOf = (s: MatchState, seat: number) => {
  const e = s.log.findLast((e) => e.kind === 'call' && e.step === s.step && e.seat === seat)
  return e && e.kind === 'call' && e.side !== null ? e.side : null
}
const sideTarget = (side: number | null) => (side === null ? undefined : `[data-guide="side-${side}"]`)

/** The tutorial script: what to say for each phase and step of the guided match. */
export function tutorialStep(s: MatchState): GuideStep | null {
  const known = s.know && Math.floor(s.step / 2) === s.know.pair ? s.know.sides[s.step % 2] : null
  const key = `${s.phase}-${s.step}`
  switch (s.phase) {
    case 'reveal':
      return { id: 'reveal', text: 'You saw steps 3 and 4, they glow green. Nobody else saw them. Call only what you saw: a bluff or a lie makes you an imposter.', target: '[data-guide="start"]' }
    case 'call':
      if (known !== null)
        return { id: key, text: `You saw this pane. Call ${known === 0 ? 'Left' : 'Right'}, the truth, so the others can follow you.`, target: sideTarget(known) }
      if (s.step < 2) return { id: key, text: `You haven’t seen step ${s.step + 1}. Stay quiet and listen to who calls it.`, target: '[data-guide="quiet"]' }
      if (s.step < 6) return { id: key, text: 'Stay quiet. Someone else saw these steps.', target: '[data-guide="quiet"]' }
      return { id: key, text: 'Steps 7 and 8 belong to the only player left: Rook. Stay quiet and hear what Rook says.', target: '[data-guide="quiet"]' }
    case 'jump': {
      if (s.step === 2) return { id: key, text: 'Jump where you saw the tempered pane.', target: sideTarget(known) }
      if (s.step === 3)
        return {
          id: key,
          text: 'Rook called the other side. You saw this pane, so Rook is bluffing. Calling a pane you never saw makes Rook an imposter.',
          target: sideTarget(known),
        }
      if (s.step < 2)
        return { id: key, text: 'Juno called it. Each pair of steps is seen by exactly one player, so Juno saw steps 1 and 2. Follow Juno.', target: sideTarget(sideOf(s, 1)) }
      if (s.step < 6) return { id: key, text: 'Vex is the one who saw steps 5 and 6. Follow Vex.', target: sideTarget(sideOf(s, 2)) }
      const rook = sideOf(s, 3)
      return { id: key, text: 'Rook is an imposter. Jump the other way.', target: sideTarget(rook === null ? null : 1 - rook) }
    }
    default:
      return null
  }
}
