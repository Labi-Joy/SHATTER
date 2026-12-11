import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { click } from '../fx/audio'

interface Props {
  icon: ReactNode
  title: string
  detail?: string
  onClick?: () => void
  disabled?: boolean
  right?: ReactNode
}

export function RowButton({ icon, title, detail, onClick, disabled, right }: Props) {
  return (
    <button
      disabled={disabled}
      onClick={() => {
        click()
        onClick?.()
      }}
      className="field flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.08] active:scale-[0.99] disabled:opacity-45"
    >
      <span className="grid size-10 shrink-0 place-items-center cut bg-white/[0.06] text-glass">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-frost">{title}</span>
        {detail && <span className="block text-[0.95rem] text-frost-dim">{detail}</span>}
      </span>
      {right ?? <ChevronRight className="size-5 shrink-0 text-frost-faint" />}
    </button>
  )
}
