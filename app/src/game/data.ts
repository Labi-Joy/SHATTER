export const ROSTER = ['Juno', 'Vex', 'Rook', 'Lux', 'Nova', 'Dex', 'Ash', 'Kit'] as const

/** One colour per seat; seat 0 is always the local player. */
export const SEAT_COLORS = ['#e8f6ff', '#f5a524', '#7ee081', '#ff6fae'] as const

export const TIMERS = { call: 12, jump: 10 }

/** What an on-chain jump is waiting on, in order. The holding panel ticks these off. */
export const WAIT = {
  send: 'Sending your jump…',
  chain: 'Waiting for the block…',
  glass: 'Zama is opening the glass…',
} as const
