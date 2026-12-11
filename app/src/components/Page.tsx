import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { TabBar } from './TabBar'
import { useNavigate } from 'react-router'

/** A full-screen menu page over the dimmed world. */
export function Page({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="screen z-10 overflow-y-auto bg-void/85">
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-0">
        <header className="flex items-center gap-3 py-2">
          <button aria-label="Back" onClick={() => ((window.history.state?.idx ?? 0) > 0 ? nav(-1) : nav('/'))} className="hud hud-sm hud-dim grid size-11 place-items-center text-glass [--fill:#0c1117]">
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="title flex-1 text-[2rem] leading-none">{title}</h1>
          {right}
        </header>
        <div className="mt-4 flex flex-col gap-5">{children}</div>
        <div className="sticky bottom-0 mt-auto bg-void pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <TabBar />
        </div>
      </div>
    </div>
  )
}
