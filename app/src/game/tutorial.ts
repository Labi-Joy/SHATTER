import type { PracticeOptions } from './engine'

/** Fixed hidden facts for the first match, chosen so every lesson lands. */
export const TUTORIAL: PracticeOptions = {
  seed: 0,
  layout: [1, 0, 0, 1, 1, 0, 0, 1],
  // You saw 3-4, Juno 1-2, Vex 5-6, Rook 7-8.
  pairs: [1, 0, 2, 3],
  liars: [3],
  plan: { lieOn: [6, 7], boldness: 1 },
}

export const TUTORIAL_NAMES = ['You', 'Juno', 'Vex', 'Rook']
