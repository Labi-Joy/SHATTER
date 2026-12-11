import { STEPS, type GameEvent, type Side } from '../game/types'

export const SPACING = 2.3
export const PANE = { w: 1.5, d: 1.7, h: 0.08, x: 0.86 }
export const END = STEPS

export const stepZ = (step: number) => -(step + 1) * SPACING
export const paneX = (side: Side) => (side === 0 ? -PANE.x : PANE.x)
export const endZ = () => stepZ(STEPS) - 0.6

/** Where a seat stands: -1 is the start platform, END is the far side. */
export interface Spot {
  step: number
  side: Side | null
  fell: boolean
}

export function spotOf(log: readonly GameEvent[], seat: number, finished: boolean): Spot {
  let spot: Spot = { step: -1, side: null, fell: false }
  for (const e of log) {
    if (e.kind !== 'step' || spot.fell) continue
    const j = e.jumps[seat]
    if (j === null || j === undefined) continue
    spot = { step: e.step, side: j, fell: e.fell.includes(seat) }
  }
  if (finished && !spot.fell) spot = { step: END, side: null, fell: false }
  return spot
}

export const spotKey = (s: Spot) => `${s.step}:${s.side ?? '-'}:${s.fell ? 1 : 0}`
export function parseSpot(key: string): Spot {
  const [step, side, fell] = key.split(':')
  return { step: Number(step), side: side === '-' ? null : (Number(side) as Side), fell: fell === '1' }
}

/** Small offsets so four robots can share a pane or platform. */
export function standAt(spot: Spot, seat: number): [number, number, number] {
  if (spot.step < 0) return [(seat - 1.5) * 0.7, 0, 0.5]
  if (spot.step >= END) return [(seat - 1.5) * 0.7, 0, endZ()]
  const dx = ((seat % 2) - 0.5) * 0.7
  const dz = seat < 2 ? -0.4 : 0.4
  return [paneX(spot.side ?? 0) + dx, PANE.h / 2, stepZ(spot.step) + dz]
}
