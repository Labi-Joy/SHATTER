import { useProgress } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import { Logo } from '../components/Logo'
import { unlockAudio } from '../fx/audio'

const TIPS = [
  'Each pair of steps is seen by exactly one player.',
  'Call only what you saw. A bluff or a lie makes you an imposter.',
  'Everyone jumps at once. Nobody can copy you.',
  'Two people claiming the same pair? At least one is bluffing.',
]

/** The bridge drawn in perspective, panes outlined in glass blue, two of them cracked. */
function BridgeArt() {
  const rows = 7
  const panes: React.ReactNode[] = []
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows
    const t1 = (r + 0.82) / rows
    const y0 = 100 - 100 * (1 - (1 - t0) ** 1.6)
    const y1 = 100 - 100 * (1 - (1 - t1) ** 1.6)
    const half = (t: number) => 46 - 34 * t
    for (const side of [-1, 1]) {
      const inner = () => 50 + side * 1.2
      const outer = (t: number) => 50 + side * half(t)
      const pts = [
        [inner(), y0],
        [outer(t0), y0],
        [outer(t1), y1],
        [inner(), y1],
      ]
      const cracked = (r === 1 && side === -1) || (r === 3 && side === 1)
      panes.push(
        <polygon key={`${r}${side}`} points={pts.map((p) => p.join(',')).join(' ')} fill={cracked ? 'rgb(255 59 78 / 0.05)' : 'rgb(79 227 240 / 0.06)'} stroke={cracked ? '#ff8a95' : '#4fe3f0'} strokeOpacity={0.35 + 0.6 * (1 - t0)} strokeWidth="0.35" />,
      )
    }
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[52%] w-full opacity-80" aria-hidden>
      {panes}
    </svg>
  )
}

/** Loading, as in the reference: key art, LOADING, the red-to-cyan bar, the bridge, a survival tip. */
export function Boot({ onDone }: { onDone: () => void }) {
  const { progress, active } = useProgress()
  const [shown, setShown] = useState(0)
  const [minDone, setMinDone] = useState(false)
  const tip = useRef(TIPS[Math.floor(Math.random() * TIPS.length)])

  useEffect(() => {
    const t = setTimeout(() => setMinDone(true), 1600)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    const id = setInterval(() => setShown((s) => Math.max(s, Math.min(progress, 100))), 120)
    return () => clearInterval(id)
  }, [progress])

  const ready = minDone && !active && shown >= 100
  useEffect(() => {
    if (!ready) return
    const go = () => {
      unlockAudio()
      onDone()
    }
    window.addEventListener('pointerdown', go, { once: true })
    window.addEventListener('keydown', go, { once: true })
    return () => {
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
    }
  }, [ready, onDone])

  const pct = ready ? 100 : Math.min(shown, 96)
  return (
    <div className="screen z-50 overflow-hidden bg-void">
      <BridgeArt />
      <div className="relative flex items-center justify-center gap-2 px-4 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <Logo className="text-[clamp(3.6rem,17vw,6.5rem)]" />
        <img src="/art/helmet.webp" alt="" className="h-[clamp(5rem,22vw,8rem)] w-auto drop-shadow-[0_0_24px_rgb(79_227_240/0.35)]" draggable={false} />
      </div>
      <div className="relative mt-[12dvh] flex flex-col items-center px-8">
        <p className="title text-[clamp(3rem,15vw,5.5rem)] leading-none text-transparent [-webkit-text-stroke:1.5px_#4fe3f0] [filter:drop-shadow(0_0_10px_rgb(79_227_240/0.5))]">
          {ready ? 'Ready' : 'Loading'}
        </p>
        <div className="hud mt-6 h-7 w-full max-w-sm p-[5px] [--c:8px] [--fill:#05070a]">
          <div className="h-full bg-gradient-to-r from-blood via-[#ff9aa5] to-glass transition-[width] duration-200 [clip-path:polygon(4px_0,100%_0,100%_100%,0_100%,0_4px)]" style={{ width: `${pct}%` }} />
        </div>
        <p className="title mt-4 h-7 text-xl text-frost">{ready ? 'Tap to start' : ''}</p>
      </div>
      <p className="title absolute inset-x-0 bottom-0 bg-gradient-to-t from-void from-60% to-transparent px-8 pt-12 pb-[max(2rem,env(safe-area-inset-bottom))] text-center text-lg leading-snug text-glass">
        Survival tip: {tip.current}
      </p>
    </div>
  )
}
