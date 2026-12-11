import type { StepResult } from './types'

/** Seconds from takeoff to landing. */
export const LAND_DELAY = 0.6
/** Gap between the others' jumps when a step resolves, so they land one at a time. */
export const STAGGER = 0.45

/** Everyone who jumps when the step resolves, in seat order. You landed the moment you tapped. */
export const jumpers = (r: StepResult, you: number) => r.jumps.flatMap((j, s) => (j !== null && s !== you ? [s] : []))

/** Seconds after the result until a seat takes off. */
export const takeoff = (r: StepResult, seat: number, you: number) => Math.max(0, jumpers(r, you).indexOf(seat)) * STAGGER

/** The bad pane breaks under the first player to land on it, or at once if only you stood there. */
export function breakAt(r: StepResult, you: number) {
  const first = jumpers(r, you).find((s) => r.fell.includes(s))
  return (first === undefined ? 0 : takeoff(r, first, you)) + LAND_DELAY
}

/** Extra seconds the staggered landings add to a step. */
export const staggerTime = (r: StepResult, you: number) => Math.max(0, jumpers(r, you).length - 1) * STAGGER
