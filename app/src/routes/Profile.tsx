import { Pencil, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { CoinIcon, CrownIcon, SkullIcon } from '../components/icons'
import { Page } from '../components/Page'
import { Portrait } from '../components/Portrait'
import { shortAddress, useSession } from '../chain/session'
import { saveProgress, statsOf } from '../game/progress'
import { skinOf } from '../game/skins'
import { useGame } from '../game/store'

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')

/** The profile from the reference: portrait, name, wallet, survival stats, equipped skin. */
export default function Profile() {
  const nav = useNavigate()
  const p = useGame((s) => s.progress)
  const st = statsOf(p.history)
  const address = useSession((s) => s.address)
  const skin = skinOf(p.skin)
  const [name, setName] = useState(p.name)
  const [editing, setEditing] = useState(false)
  const save = () => {
    const progress = { ...useGame.getState().progress, name: name.trim().slice(0, 16) }
    saveProgress(progress)
    useGame.setState({ progress })
    setEditing(false)
  }

  return (
    <Page title="Profile">
      <section className="panel flex items-center gap-4 p-4">
        <Portrait color={skin.color} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <label htmlFor="pname" className="title text-sm text-frost-dim">Player name</label>
            <div className="hud hud-sm mt-1 flex h-11 items-center gap-2 pr-2 pl-3 [--fill:#08161b]">
              <input
                id="pname"
                value={name}
                maxLength={16}
                readOnly={!editing}
                onFocus={() => setEditing(true)}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => name.trim() !== p.name && save()}
                placeholder="Your name"
                className="title min-w-0 flex-1 bg-transparent text-lg text-frost outline-none placeholder:text-frost-faint"
              />
              <Pencil className="size-4 shrink-0 text-glass" />
            </div>
          </form>
          <div>
            <div className="title text-sm text-frost-dim">Connected wallet</div>
            <div className="hud hud-sm num mt-1 flex h-11 items-center justify-between gap-2 px-3 [--fill:#08161b]">
              <span className="truncate">{address ? shortAddress(address) : 'Practice only'}</span>
              <Wallet className="size-4 shrink-0 text-glass" />
            </div>
          </div>
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="title text-center text-xl text-frost-dim">Survival stats</h2>
        <dl className="mt-3 divide-y divide-white/[0.08]">
          <div className="flex items-center justify-between py-3">
            <dt className="title text-xl">Wins</dt>
            <dd className="title num flex items-center gap-2 text-3xl">
              {st.wins} <CrownIcon className="size-6 text-frost-dim" />
            </dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="title text-xl leading-tight">
              Betrayal rate
              <span className="block text-base text-frost-dim">Imposter wins</span>
            </dt>
            <dd className="title num flex items-center gap-2 text-3xl text-blood">
              <SkullIcon className="size-6" /> {pct(st.imposterWins, st.imposterGames)}
            </dd>
          </div>
          <div className="flex items-center justify-between py-3">
            <dt className="title text-xl">Matches played</dt>
            <dd className="title num text-3xl">{st.played}</dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <section className="panel flex flex-col items-center gap-2 p-4 text-center">
          <h2 className="title text-lg">Equipped skin</h2>
          <Avatar color={skin.color} size="lg" />
          <div className={`title text-lg ${skin.rarity === 'Legendary' ? 'text-gold' : skin.rarity === 'Epic' ? 'text-blood' : 'text-glass'}`}>{skin.name}</div>
          <Button onClick={() => nav('/shop')} className="title">Change</Button>
        </section>
        <section className="panel flex flex-col items-center gap-2 p-4 text-center">
          <h2 className="title text-lg">Your record</h2>
          <div className="title num flex items-center gap-2 text-3xl text-gold">
            {p.coins.toLocaleString()} <CoinIcon className="size-6" />
          </div>
          <div className="text-sm text-frost-dim">coins to spend</div>
          <div className="title num text-2xl">{pct(st.survived, st.played)}</div>
          <div className="text-sm text-frost-dim">crossed alive</div>
        </section>
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed text-frost-faint">
        This project is not audited, endorsed or operated by Zama. Use at your own risk.
      </p>
    </Page>
  )
}
