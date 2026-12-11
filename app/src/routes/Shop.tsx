import { Check, Lock } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { CoinIcon } from '../components/icons'
import { Page } from '../components/Page'
import { buy as buySound } from '../fx/audio'
import { saveProgress } from '../game/progress'
import { SKINS, skinOf } from '../game/skins'
import { useGame } from '../game/store'

const SkinPreview = lazy(() => import('../world/SkinPreview'))

/** Skins, as in the reference shop: a big preview, the rack beside it, buy or equip below. */
export default function Shop() {
  const p = useGame((s) => s.progress)
  const [pick, setPick] = useState(p.skin)
  const skin = skinOf(pick)
  const owned = p.owned.includes(skin.id)
  const equipped = p.skin === skin.id

  const update = (next: Partial<typeof p>) => {
    const progress = { ...useGame.getState().progress, ...next }
    saveProgress(progress)
    useGame.setState({ progress })
  }

  return (
    <Page
      title="Skins"
      right={
        <span className="hud hud-sm num flex h-11 items-center gap-2 px-3 font-semibold [--fill:#08161b]">
          {p.coins.toLocaleString()} <CoinIcon className="size-5 text-gold" />
        </span>
      }
    >
      <div className="grid grid-cols-[1fr_7.5rem] gap-3">
        <div className="panel relative h-[min(52dvh,26rem)] overflow-hidden [--fill:#071116]">
          <Suspense fallback={null}>
            <SkinPreview color={skin.color} />
          </Suspense>
          <div className="pointer-events-none absolute inset-x-0 top-3 text-center">
            <div className={`title text-2xl ${skin.rarity === 'Legendary' ? 'text-gold' : skin.rarity === 'Epic' ? 'text-blood' : 'text-glass'}`}>{skin.name}</div>
            <div className="title text-sm text-frost-dim">{skin.rarity}</div>
          </div>
        </div>
        <ul className="flex max-h-[min(52dvh,26rem)] flex-col gap-2 overflow-y-auto pr-0.5" aria-label="Skins">
          {SKINS.map((s) => {
            const has = p.owned.includes(s.id)
            return (
              <li key={s.id}>
                <button
                  onClick={() => setPick(s.id)}
                  aria-pressed={pick === s.id}
                  className={`hud hud-sm flex w-full flex-col items-center gap-1 px-1 py-2 ${pick === s.id ? '[--fill:#0b3a41]' : 'hud-dim [--fill:#0c1117]'}`}
                >
                  {p.skin === s.id && <span className="title text-[0.7rem] text-glass">Equipped</span>}
                  <Avatar color={s.color} size="md" />
                  <span className="title text-sm">{s.name}</span>
                  <span className="flex items-center gap-1 text-xs text-frost-dim">
                    {has ? <Check className="size-3.5 text-glass" /> : p.coins < s.price ? <Lock className="size-3.5" /> : <CoinIcon className="size-3.5 text-gold" />}
                    {has ? 'Owned' : s.price.toLocaleString()}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="panel flex items-center gap-4 p-4">
        <div className="min-w-0 flex-1">
          <div className="title text-xl">{skin.name}</div>
          <div className="text-sm text-frost-dim">Paint for your robot. Looks only: nothing here changes the odds.</div>
        </div>
        {equipped ? (
          <Button disabled className="title">Equipped</Button>
        ) : owned ? (
          <Button kind="accent" className="title" onClick={() => update({ skin: skin.id })}>Equip</Button>
        ) : (
          <Button
            kind="primary"
            className="title"
            disabled={p.coins < skin.price}
            icon={<CoinIcon className="size-4 text-gold" />}
            onClick={() => {
              buySound()
              update({ coins: p.coins - skin.price, owned: [...p.owned, skin.id], skin: skin.id })
            }}
          >
            Buy · {skin.price.toLocaleString()}
          </Button>
        )}
      </div>
      {!owned && p.coins < skin.price && <p className="-mt-2 text-center text-sm text-frost-dim">{(skin.price - p.coins).toLocaleString()} more coins. A win on-chain pays 150.</p>}
    </Page>
  )
}
