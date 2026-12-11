import { ClipboardList, Home, Loader2, RotateCcw, ShieldCheck } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { CoinIcon } from '../components/icons'
import { lose, reveal as revealSound, win } from '../fx/audio'
import { saveProgress, youWon } from '../game/progress'
import { useGame } from '../game/store'
import { STEPS } from '../game/types'
import { useMatchView } from './useMatch'
import { NETWORKS, txUrl } from '../chain/networks'
import { useSession } from '../chain/session'

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** "Imposter revealed", laid out like the reference: the crew grid, the payout, the summary. Imposters are whoever bluffed or lied, so there may be several, or none. */
export function EndScreen({ onAgain, onHome, onBoard }: { onAgain: () => void; onHome: () => void; onBoard: () => void }) {
  const v = useMatchView()
  const o = v.outcome!
  const [shown, setShown] = useState(false)
  const won = youWon(o, v.you)
  const name = (s: number) => (s === v.you ? 'You' : v.players[s].name)
  const imps = o.imposters
  const honestMade = o.survivors.filter((s) => !imps.includes(s))
  const impMade = o.survivors.filter((s) => imps.includes(s))
  const cheated = imps.includes(v.you)
  const fair = imps.length === 0
  const fellAt = v.log.find((e) => e.kind === 'step' && e.fell.includes(v.you))
  const crossed = fellAt && fellAt.kind === 'step' ? fellAt.step : STEPS
  const earned = v.mode === 'tutorial' ? 0 : (v.progress.history[0]?.coins ?? 0)

  useEffect(() => {
    const t = setTimeout(() => {
      setShown(true)
      revealSound()
      setTimeout(() => (won ? win() : lose()), 500)
    }, 1200)
    return () => clearTimeout(t)
  }, [won])

  const verdict =
    o.winner === 'imposter'
      ? `${list(impMade.map(name))} crossed with ${honestMade.length === 0 ? 'no honest player' : 'only one honest player'}. ${impMade.length > 1 ? 'The imposters take' : impMade[0] === v.you ? 'You take' : 'The imposter takes'} the pot.`
      : o.winner === 'crew'
        ? fair
          ? `Nobody bluffed or lied. ${list(honestMade.map(name))} crossed and ${honestMade.length > 1 ? 'share the pot equally' : 'takes the pot'}.`
          : `${list(honestMade.map(name))} crossed honestly and ${honestMade.length > 1 ? 'share the pot' : honestMade[0] === v.you ? 'take the pot' : 'takes the pot'}.`
        : 'Nobody reached the far side.'
  const headline = fair ? 'No imposter!' : imps.length > 1 ? 'Imposters revealed!' : 'Imposter revealed!'
  const named = fair ? 'Everyone played fair' : `${imps.length > 1 ? 'Imposters' : 'The imposter'}: ${list(imps.map((s) => (s === v.you ? 'you' : v.players[s].name)))}`

  return (
    <div className="pointer-events-auto screen z-30 flex flex-col overflow-y-auto bg-void/70 px-4 pt-[calc(var(--hud-top,4rem)+0.25rem)] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className={`panel mx-auto mt-auto w-full max-w-md p-5 sm:my-auto ${won ? '' : 'danger'}`}>
        <h2 className={`title text-center text-[2.6rem] leading-none ${fair ? 'text-safe [text-shadow:0_0_22px_rgb(74_222_128/0.4)]' : 'text-blood [text-shadow:0_0_22px_rgb(255_59_78/0.45)]'}`}>{headline}</h2>
        <p className={`title mt-2 text-center text-xl ${won ? 'text-glass' : 'text-frost-dim'}`}>
          {cheated && won ? 'You fooled them' : won ? 'You made it' : o.survivors.includes(v.you) ? 'Crossed, but lost' : 'Shattered'}
        </p>

        <div className="mt-5 grid grid-cols-4 gap-2">
          {v.players.map((p) => {
            const isImp = imps.includes(p.seat)
            return (
              <motion.div
                key={p.seat}
                animate={shown && !fair ? { opacity: isImp ? 1 : 0.5, scale: isImp ? 1.08 : 1 } : { opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                className={`hud hud-sm flex flex-col items-center gap-1.5 px-1 pt-3 pb-2 ${shown && isImp ? 'hud-red [--fill:#2a0a10]' : 'hud-dim [--fill:#0c1117]'}`}
              >
                <Avatar color={p.color} size="md" dead={!o.survivors.includes(p.seat)} />
                <span className="max-w-full truncate text-sm font-semibold">{name(p.seat)}</span>
              </motion.div>
            )
          })}
        </div>
        <p className={`mt-3 text-center font-display text-3xl font-bold italic transition-opacity ${shown ? `${fair ? 'text-safe' : 'text-blood'} opacity-100` : 'opacity-0'}`}>
          {shown ? named : '·'}
        </p>
        <p className="mt-1 text-center text-frost-dim">{verdict}</p>

        {earned > 0 && (
          <div className="mt-4 text-center">
            <div className="title text-base text-frost-dim">Payout</div>
            <div className="title num flex items-center justify-center gap-2 text-3xl text-gold">
              +{earned} <CoinIcon className="size-7" />
            </div>
          </div>
        )}

        <dl className="hud hud-sm hud-dim mt-4 grid grid-cols-2 px-4 py-3 [--fill:#0c1117]">
          <dt className="title text-frost-dim">Steps cleared</dt>
          <dd className="title num text-right">
            {crossed} / {STEPS}
          </dd>
          <dt className="title text-frost-dim">Game summary</dt>
          <dd className="title num text-right">
            {o.survivors.length} crossed · {v.players.length - o.survivors.length} fell
          </dd>
        </dl>

        {v.mode === 'tutorial' && <NameField />}
        {v.settle && <Settlement state={v.settle.state} tx={v.settle.tx} />}

        <div className="mt-5 flex flex-col gap-2">
          <Button kind="primary" size="lg" glow icon={<RotateCcw className="size-5" />} onClick={onAgain} className="title text-xl">
            Next match
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={<ClipboardList className="size-4" />} onClick={onBoard}>
              Calls board
            </Button>
            <Button kind="ghost" icon={<Home className="size-4" />} onClick={onHome}>
              Lobby
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** After the guided match: a name, so the record feels like theirs. */
function NameField() {
  const saved = useGame((s) => s.progress.name)
  const [name, setName] = useState(saved)
  const save = () => {
    const progress = { ...useGame.getState().progress, name: name.trim().slice(0, 16) }
    saveProgress(progress)
    useGame.setState({ progress })
  }
  return (
    <form
      className="mt-5 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <label htmlFor="name" className="font-semibold">
        You got out. Pick a name for your record.
      </label>
      <div className="flex gap-2">
        <input id="name" value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} placeholder="Your name" className="field h-11 min-w-0 flex-1 px-3 text-base text-frost placeholder:text-frost-faint focus:outline-2 focus:outline-glass" />
        <Button type="submit" disabled={!name.trim() || name.trim() === saved}>
          {saved && name.trim() === saved ? 'Saved' : 'Save'}
        </Button>
      </div>
    </form>
  )
}

/** On-chain: the result is checked by the contract after this screen appears. */
function Settlement({ state, tx }: { state: 'pending' | 'done' | 'failed'; tx?: string }) {
  const net = useSession((s) => s.net)
  return (
    <div className="field mt-4 flex items-center gap-3 px-4 py-3 text-sm">
      {state === 'pending' && (
        <>
          <Loader2 className="size-4 shrink-0 animate-spin text-glass" />
          <span className="text-frost-dim">Settling on {NETWORKS[net].short}: the contract is checking the decryption proof.</span>
        </>
      )}
      {state === 'done' && (
        <>
          <ShieldCheck className="size-4 shrink-0 text-glass" />
          <span className="flex-1 text-frost-dim">Verified on-chain.</span>
          <a className="font-semibold text-glass underline-offset-2 hover:underline" href={tx ? txUrl(net, tx) : NETWORKS[net].explorer} target="_blank" rel="noreferrer">
            View transaction
          </a>
        </>
      )}
      {state === 'failed' && <span className="text-[#ff7380]">Settling didn't go through. The result stays sealed on-chain and anyone can settle it later.</span>}
    </div>
  )
}
