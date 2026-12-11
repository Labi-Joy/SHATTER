import { Check, Loader2, ArrowBigLeft, ArrowBigRight, Eye, FastForward, Lock, MicOff, Skull, VenetianMask } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Avatar } from '../components/Avatar'
import { MicIcon, PingLeftIcon, PingRightIcon, ScannerIcon } from '../components/icons'
import { Button } from '../components/Button'
import { Sheet } from '../components/Sheet'
import { creak } from '../fx/audio'
import { WAIT } from '../game/data'
import { answer, fastForward } from '../game/match'
import { stepsOfPair } from '../game/rules'
import type { Side } from '../game/types'
import { SideName, pairName, sideName } from '../game/words'
import { useMatchView } from './useMatch'

type View = ReturnType<typeof useMatchView>

export function RevealSheet({ v }: { v: View }) {
  const k = v.know!
  const [a, b] = stepsOfPair(k.pair)
  return (
    <Sheet
      title="Your panes"
      subtitle="Get across alive. Nobody is dealt a role: what you call decides if you're an imposter."
      footer={
        <Button kind="primary" size="lg" className="w-full" onClick={() => answer('reveal', 'ok')} data-guide="start">
          Step up to the bridge
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="field relative px-4 py-3">
          <span className="absolute inset-y-0 left-0 w-[3px] bg-safe" />
          <p className="flex items-center gap-2 font-semibold">
            <Eye className="size-4 text-safe" /> You saw {pairName(k.pair)}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[a, b].map((step, i) => (
              <div key={step} className="cut bg-white/[0.05] px-3 py-2">
                <div className="text-sm text-frost-dim">Step {step + 1}</div>
                <div className="display text-2xl font-bold">{SideName(k.sides[i])}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-frost-dim">Every other step, you have to trust someone else. Each pair of steps is seen by exactly one player.</p>
        </div>
        <div className="field relative px-4 py-3">
          <span className="absolute inset-y-0 left-0 w-[3px] bg-blood" />
          <p className="flex items-center gap-2 font-semibold">
            <VenetianMask className="size-4 text-[#ff7380]" /> Who is an imposter
          </p>
          <p className="mt-1 text-frost-dim">
            Anyone who <span className="text-frost">bluffs</span> (calls a pane they never saw) or <span className="text-frost">lies</span> (calls their own pane wrong). There can be several, or none. Call only what you saw, or stay quiet, and you're honest.
          </p>
        </div>
        <p className="flex items-center gap-2 text-sm text-frost-dim">
          <Lock className="size-4 shrink-0" />
          {v.mode === 'chain' ? 'Only your wallet can decrypt these panes.' : 'Practice table: the answer is kept in your browser and stays hidden.'}
        </p>
      </div>
    </Sheet>
  )
}

/** One control in the dock: icon over a label, framed like the reference buttons. */
function DockButton({ icon, label, onClick, tone = 'glass', disabled, guide, note }: { icon: React.ReactNode; label: string; onClick?: () => void; tone?: 'glass' | 'red' | 'green' | 'dim'; disabled?: boolean; guide?: string; note?: React.ReactNode }) {
  const edge = tone === 'red' ? 'hud-red [--fill:#2a0a10]' : tone === 'green' ? 'hud-green [--fill:#0b2a1c]' : tone === 'dim' ? 'hud-dim [--fill:#0c1117]' : '[--fill:#08202a]'
  return (
    <button
      data-guide={guide}
      disabled={disabled}
      onClick={onClick}
      className={`hud hud-sm flex min-h-16 items-center justify-center gap-2.5 px-3 py-2 transition-[transform,opacity] duration-100 active:scale-[0.97] disabled:opacity-40 ${edge}`}
    >
      <span className={tone === 'red' ? 'text-[#ff7380]' : tone === 'green' ? 'text-safe' : 'text-glass'}>{icon}</span>
      <span className="flex flex-col items-start">
        <span className="title text-lg leading-tight text-frost">{label}</span>
        {note}
      </span>
    </button>
  )
}

/** The bottom control dock from the reference: a prompt line over a 2x2 grid. */
function Dock({ title, line, children }: { title: React.ReactNode; line?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="panel pointer-events-auto mx-auto w-full max-w-lg px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [--fill:rgb(8_14_19/0.94)]">
      <div className="px-1 pb-2.5">
        <div className="title text-xl leading-tight">{title}</div>
        {line && <p className="mt-0.5 text-[0.95rem] text-frost-dim" data-guide-above>{line}</p>}
      </div>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  )
}

const BoardKey = ({ onBoard }: { onBoard: () => void }) => <DockButton guide="board" icon={<ScannerIcon className="size-6" />} label="Scanner" note={<span className="text-xs text-frost-faint">Calls board</span>} onClick={onBoard} />

export function CallSheet({ v, onBoard }: { v: View; onBoard: () => void }) {
  const known = v.knownSide
  return (
    <Dock
      title={`Call step ${v.step + 1}`}
      line={
        known !== null
          ? `You saw it: ${sideName(known)}. Call it true, or lie and become an imposter.`
          : 'You haven\u2019t seen this pane. Stay quiet, or bluff and become an imposter.'
      }
    >
      <BoardKey onBoard={onBoard} />
      <DockButton guide="quiet" tone="dim" icon={<MicOff className="size-6" />} label="Stay quiet" onClick={() => answer('call', null)} />
      {([0, 1] as Side[]).map((s) => (
        <DockButton
          key={s}
          guide={`side-${s}`}
          tone={known === s ? 'green' : s === 0 ? 'red' : 'glass'}
          icon={s === 0 ? <PingLeftIcon className="size-7" /> : <PingRightIcon className="size-7" />}
          label={`Ping ${sideName(s)}`}
          note={known === s ? <span className="text-xs font-semibold text-safe">You saw this</span> : undefined}
          onClick={() => answer('call', s)}
        />
      ))}
    </Dock>
  )
}

export function ShoutSheet({ v }: { v: View }) {
  return (
    <Dock title="Listening" line={v.status ?? v.board.sentence}>
      <DockButton disabled tone="dim" icon={<ScannerIcon className="size-6" />} label="Scanner" />
      <DockButton disabled tone="dim" icon={<MicIcon className="size-6" />} label="Voices" />
      <DockButton disabled tone="red" icon={<PingLeftIcon className="size-7" />} label="Ping left" />
      <DockButton disabled icon={<PingRightIcon className="size-7" />} label="Ping right" />
    </Dock>
  )
}

export function JumpSheet({ v, onBoard }: { v: View; onBoard: () => void }) {
  const known = v.knownSide
  if (v.myJump !== null) return <Holding v={v} side={v.myJump} onBoard={onBoard} />
  const callers = (s: Side) => {
    const who = v.calls.filter((c) => c.side === s)
    if (!who.length) return <span className="text-xs text-frost-faint">No calls</span>
    return (
      <span className="mt-0.5 flex gap-1">
        {who.map((c) => (
          <Avatar key={c.seat} color={v.players[c.seat].color} size="xs" ring={v.board.suspects.some((x) => x.seat === c.seat) ? 'blood' : null} />
        ))}
      </span>
    )
  }
  return (
    <Dock title={`Jump · step ${v.step + 1}`} line={v.board.sentence}>
      <BoardKey onBoard={onBoard} />
      <div className="hud hud-sm hud-dim flex min-h-16 items-center px-3 text-sm text-frost-dim [--fill:#0c1117]">Everyone jumps at once. Nobody sees yours.</div>
      {([0, 1] as Side[]).map((s) => (
        <DockButton
          key={s}
          guide={`side-${s}`}
          tone={known === s ? 'green' : s === 0 ? 'red' : 'glass'}
          icon={s === 0 ? <ArrowBigLeft className="size-7" /> : <ArrowBigRight className="size-7" />}
          label={`Jump ${sideName(s)}`}
          note={known === s ? <span className="text-xs font-semibold text-safe">You saw this</span> : callers(s)}
          onClick={() => answer('jump', s)}
        />
      ))}
    </Dock>
  )
}

export function ResolveSheet({ v }: { v: View }) {
  const r = v.result
  if (!r) return null
  const fell = r.fell.map((s) => (s === v.you ? 'You' : v.players[s].name))
  const youFell = r.fell.includes(v.you)
  return (
    <Sheet>
      <div className="flex items-center gap-3">
        <span className={`grid size-11 place-items-center rounded-full ${fell.length ? 'bg-blood/15 text-blood' : 'bg-glass/15 text-glass'}`}>
          {fell.length ? <Skull className="size-6" /> : <ShieldIcon />}
        </span>
        <div>
          <p className="display text-2xl font-bold">
            {youFell ? 'The glass gave way.' : fell.length ? `${fell.join(' and ')} fell.` : 'Everyone landed.'}
          </p>
          <p className="text-frost-dim">The {sideName(r.safe)} pane of step {r.step + 1} was tempered.</p>
        </div>
      </div>
    </Sheet>
  )
}

const ShieldIcon = () => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

export function SpectateSheet({ v }: { v: View }) {
  const [fast, setFast] = useState(false)
  return (
    <Sheet>
      <div className="flex items-center gap-3">
        <VenetianMask className="size-6 shrink-0 text-frost-dim" />
        <p className="flex-1 text-frost-dim">You're out. Watch who makes it, and find out who lied.</p>
        <Button
          kind={fast ? 'primary' : 'secondary'}
          icon={<FastForward className="size-4" />}
          onClick={() => {
            fastForward(!fast)
            setFast(!fast)
          }}
        >
          {fast ? 'Fast' : 'Speed up'}
        </Button>
      </div>
      <p className="mt-2 text-sm text-frost-faint">{v.board.sentence}</p>
    </Sheet>
  )
}

/** After the tap: you're on the glass, waiting for everyone else to land. */
function Holding({ v, side, onBoard }: { v: View; side: Side; onBoard: () => void }) {
  useEffect(() => {
    const id = setInterval(creak, 1700)
    creak()
    return () => clearInterval(id)
  }, [])
  // On your own steps you already know how this ends; only the others are in doubt.
  const sure = v.knownSide === null ? null : v.knownSide === side
  const line = (
    <span className="flex flex-col gap-1.5">
      {sure !== null && (
        <span className={`font-semibold ${sure ? 'text-safe' : 'text-blood'}`}>
          {sure ? 'Safe. You saw this pane. Now watch the others.' : 'Wrong pane. You saw the other one.'}
        </span>
      )}
      {v.mode === 'chain' ? (
        <WaitTrack status={v.status} />
      ) : (
        sure === null && (
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin text-glass" /> {v.status ?? 'The glass is holding…'}
          </span>
        )
      )}
    </span>
  )
  return (
    <Dock title={`You're on the ${sideName(side)} pane`} line={line}>
      <BoardKey onBoard={onBoard} />
      <DockButton disabled tone="dim" icon={<MicIcon className="size-6" />} label="Sealed" />
      <DockButton disabled tone={side === 0 ? 'green' : 'dim'} icon={<ArrowBigLeft className="size-7" />} label="Jump left" />
      <DockButton disabled tone={side === 1 ? 'green' : 'dim'} icon={<ArrowBigRight className="size-7" />} label="Jump right" />
    </Dock>
  )
}

const TRACK = [
  { line: WAIT.send, label: 'Signed' },
  { line: WAIT.chain, label: 'On-chain' },
  { line: WAIT.glass, label: 'Glass' },
] as const

/** Where an on-chain jump is: each stage ticks off as it happens, so the wait reads as progress. */
function WaitTrack({ status }: { status: string | null }) {
  const at = TRACK.findIndex((t) => t.line === status)
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
      {TRACK.map((t, i) => {
        const done = at > i
        const now = at === i
        return (
          <span key={t.label} className="flex items-center gap-1.5">
            {i > 0 && <span className={`h-px w-3 ${done || now ? 'bg-glass' : 'bg-white/15'}`} />}
            <span className={`flex items-center gap-1 ${done ? 'text-safe' : now ? 'text-frost' : 'text-frost-faint'}`}>
              {done ? <Check className="size-3.5" /> : now ? <Loader2 className="size-3.5 animate-spin text-glass" /> : <span className="size-1.5 rounded-full bg-current" />}
              {t.label}
            </span>
          </span>
        )
      })}
    </span>
  )
}
