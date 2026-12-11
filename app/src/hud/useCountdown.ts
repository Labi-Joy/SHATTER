import { useEffect, useState } from 'react'
import { tick } from '../fx/audio'

/** Seconds left until `deadline`, ticking audibly for the last three. */
export function useCountdown(deadline: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!deadline) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [deadline])
  const left = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null
  useEffect(() => {
    if (left !== null && left > 0 && left <= 3) tick()
  }, [left])
  return left
}
