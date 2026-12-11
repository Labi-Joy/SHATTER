import type { ReactNode } from 'react'

type Tone = 'glass' | 'blood' | 'plain' | 'gold'
const TONE: Record<Tone, string> = {
  glass: 'bg-glass/15 text-glass',
  blood: 'bg-blood/15 text-[#ff7380]',
  gold: 'bg-gold/15 text-gold',
  plain: 'bg-white/[0.07] text-frost-dim',
}

export function Tag({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 cut cut-sm px-2 py-0.5 text-sm font-semibold ${TONE[tone]}`}>{children}</span>
}
