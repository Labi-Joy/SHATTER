import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  title?: ReactNode
  subtitle?: ReactNode
  onBack?: () => void
  right?: ReactNode
  children: ReactNode
  wide?: boolean
  /** Stays in view below the scrolling content: the sheet's main action. */
  footer?: ReactNode
  /** Outside a match there's no HUD to keep clear, so the sheet may use most of the screen. */
  tall?: boolean
}

/** The bottom panel every in-match decision sits in. */
export function Sheet({ title, subtitle, onBack, right, children, wide, footer, tall }: Props) {
  return (
    <div
      className={`panel pointer-events-auto mx-auto flex w-full flex-col ${tall ? 'max-h-[88dvh]' : 'max-h-[min(60dvh,calc(100dvh-var(--hud-top,4rem)-0.75rem))]'} ${wide ? 'max-w-2xl' : 'max-w-lg'} pb-[env(safe-area-inset-bottom)]`}
    >
      {(title || onBack || right) && (
        <div className="flex items-start gap-3 px-5 pt-4 pb-1">
          {onBack && (
            <button aria-label="Back" onClick={onBack} className="-ml-1 grid size-9 place-items-center cut text-frost-dim hover:bg-white/[0.06]">
              <ArrowLeft className="size-5" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            {title && <h2 className="display text-[1.6rem] leading-tight font-bold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-frost-dim">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      <div className={`overflow-y-auto px-5 pt-3 ${footer ? 'pb-3' : 'pb-5'}`}>{children}</div>
      {footer && <div className="px-5 pt-1 pb-5">{footer}</div>}
    </div>
  )
}
