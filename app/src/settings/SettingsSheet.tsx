import { Sheet } from '../components/Sheet'
import { setSetting, useSettings, type Settings } from './store'

function Toggle({ label, detail, k }: { label: string; detail: string; k: keyof Settings }) {
  const on = useSettings((s) => s[k]) as boolean
  return (
    <label className="field flex cursor-pointer items-center gap-4 px-4 py-3">
      <span className="flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-frost-dim">{detail}</span>
      </span>
      <input type="checkbox" className="peer sr-only" checked={on} onChange={(e) => setSetting(k, e.target.checked as never)} />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-white/[0.12] transition-colors peer-checked:bg-glass peer-focus-visible:outline-2 peer-focus-visible:outline-glass after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-frost after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-glass-ink" />
    </label>
  )
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const volume = useSettings((s) => s.volume)
  const quality = useSettings((s) => s.quality)
  return (
    <Sheet title="Settings" onBack={onClose}>
      <div className="flex flex-col gap-2">
        <Toggle k="muted" label="Mute" detail="Silence all sound." />
        <label className="field flex items-center gap-4 px-4 py-3">
          <span className="w-20 font-semibold">Volume</span>
          <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setSetting('volume', Number(e.target.value))} className="flex-1 accent-[#4fe3f0]" />
        </label>
        <Toggle k="timers" label="Turn timers" detail="Calls and jumps answer themselves when time runs out." />
        <Toggle k="tips" label="Tips" detail="Short hints the first time something new happens." />
        <Toggle k="calm" label="Calm motion" detail="Camera cuts instead of moves; no shaking." />
        <Toggle k="largeText" label="Larger text" detail="Bigger text everywhere." />
        <div className="field flex items-center gap-4 px-4 py-3">
          <span className="flex-1 font-semibold">Graphics</span>
          <div className="flex gap-1 cut bg-white/[0.05] p-1">
            {(['low', 'high'] as const).map((q) => (
              <button key={q} onClick={() => setSetting('quality', q)} className={`h-9 w-20 cut cut-sm font-semibold ${quality === q ? 'bg-glass text-glass-ink' : 'text-frost-dim'}`}>
                {q === 'low' ? 'Fast' : 'Sharp'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
