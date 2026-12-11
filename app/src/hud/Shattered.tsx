import { Eye } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Cracks } from '../components/Cracks'
import { useGame } from '../game/store'
import { calmMotion } from '../settings/store'
import { breakAt } from '../game/landing'

/** The moment you fall, as in the reference: the screen cracks red. Watch on, or start again. */
export function Shattered({ onNext }: { onNext: () => void }) {
  const step = useGame((s) => (s.phase === 'resolve' && s.result?.fell.includes(s.you) ? s.result.step : null))
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    if (step === null) return
    const { result, you } = useGame.getState()
    const show = setTimeout(() => setOpen(step), (result ? breakAt(result, you) : 0.6) * 1000 + 150)
    return () => clearTimeout(show)
  }, [step])

  // Its own timer: the match moves on long before this closes.
  useEffect(() => {
    if (open === null) return
    const hide = setTimeout(() => setOpen(null), 6000)
    return () => clearTimeout(hide)
  }, [open])

  return (
    <AnimatePresence>
      {open !== null && (
        <motion.div
          key="shattered"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 } }}
          transition={{ duration: 0.08 }}
          className="pointer-events-auto screen z-40 flex flex-col items-center justify-center bg-[#2a0508]/88 px-6 text-center"
        >
          <Cracks seed={open * 13 + 5} className="absolute inset-0 size-full text-[#ff8a95]/70" />
          <motion.div
            initial={calmMotion() ? false : { scale: 1.25, rotate: -2 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 22 }}
            className="relative"
          >
            <p className="title text-[clamp(3.8rem,19vw,7.5rem)] leading-none text-white [text-shadow:0_0_28px_rgb(255_59_78/0.6)]">Shattered!</p>
            <p className="title mt-4 text-[clamp(1.8rem,9vw,3rem)] leading-[1.05] text-blood">You've been eliminated!</p>
            <p className="mt-3 text-[#ffd0d4]">You fell on step {open + 1}. The others cross on without you.</p>
          </motion.div>
          <div className="relative mt-10 flex w-full max-w-xs flex-col items-center gap-3">
            <button onClick={() => setOpen(null)} className="hud title flex h-14 w-full items-center justify-center gap-2 text-lg [--fill:#0b2a31] text-frost">
              <Eye className="size-5 text-glass" /> Watch · spot the bluffs
            </button>
            <button onClick={onNext} className="title px-4 py-2 text-base text-glass hover:text-frost">
              Next match
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
