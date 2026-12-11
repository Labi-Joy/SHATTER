import type { Side } from './types'

export const sideName = (s: Side) => (s === 0 ? 'left' : 'right')
export const SideName = (s: Side) => (s === 0 ? 'Left' : 'Right')
export const stepName = (step: number) => `step ${step + 1}`
export const pairName = (pair: number) => `steps ${pair * 2 + 1}–${pair * 2 + 2}`

export const words = {
  imposter: 'imposter',
  crew: 'crew',
  call: 'Call',
  quiet: 'Stay quiet',
  jump: 'Jump',
}
