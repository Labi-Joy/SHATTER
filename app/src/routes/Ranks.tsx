import { ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Avatar } from '../components/Avatar'
import { CoinIcon } from '../components/icons'
import { Page } from '../components/Page'
import { leaderboard, type Standing } from '../chain/leaderboard'
import { addressUrl, deploymentOf, NETWORKS } from '../chain/networks'
import { shortAddress, useSession } from '../chain/session'
import { SEAT_COLORS } from '../game/data'
import { useGame } from '../game/store'

/** Leaderboard and history, as in the reference. Standings come from settled matches on the selected network. */
export default function Ranks() {
  const [tab, setTab] = useState<'board' | 'history'>('board')
  const [rows, setRows] = useState<Standing[] | null>(null)
  const [failed, setFailed] = useState(false)
  const address = useSession((s) => s.address)?.toLowerCase()
  const net = useSession((s) => s.net)
  const contract = deploymentOf(net)?.address
  const history = useGame((s) => s.progress.history)

  useEffect(() => {
    setRows(null)
    setFailed(false)
    leaderboard(net)
      .then(setRows)
      .catch(() => setFailed(true))
  }, [net])

  const mine = rows?.findIndex((r) => r.address === address) ?? -1

  return (
    <Page title="Leaderboard & history">
      <div className="grid grid-cols-2" role="tablist">
        {(['board', 'history'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`title border-b-2 pb-2 text-xl ${tab === t ? 'border-glass text-glass' : 'border-white/[0.08] text-frost-faint'}`}
          >
            {t === 'board' ? 'Leaderboard' : 'History'}
          </button>
        ))}
      </div>

      {tab === 'board' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="panel px-4 py-3 text-center">
              <div className="title text-sm text-frost-dim">Global rank</div>
              <div className="title num text-4xl text-glass">{mine >= 0 ? `#${mine + 1}` : '–'}</div>
            </div>
            <div className="panel danger px-4 py-3 text-center">
              <div className="title text-sm text-frost-dim">Survival rating</div>
              <div className="title num text-4xl text-blood">
                {mine >= 0 ? rows![mine].rating.toLocaleString() : '–'} <span className="text-xl">SR</span>
              </div>
            </div>
          </div>
          {rows !== null && mine < 0 && <p className="text-center text-frost-dim">{address ? `Finish an on-chain match on ${NETWORKS[net].short} to get a rank.` : 'Play on-chain to get a rank.'}</p>}

          <section className="panel p-4">
            <h2 className="title text-center text-2xl">Top survivors</h2>
            <p className="title text-center text-sm text-frost-dim">Settled on {NETWORKS[net].name}</p>
            <ol className="mt-3 flex flex-col gap-2">
              {rows === null && !failed && <li className="py-6 text-center text-frost-dim">Reading the chain…</li>}
              {failed && <li className="py-6 text-center text-frost-dim">The network didn't answer. Try again in a moment.</li>}
              {rows?.length === 0 && <li className="py-6 text-center text-frost-dim">No settled matches yet. Be the first across.</li>}
              {rows?.slice(0, 20).map((r, i) => (
                <li key={r.address} className={`hud hud-sm flex items-center gap-3 py-2 pr-4 pl-2 ${r.address === address ? '[--fill:#0b3a41]' : i < 3 ? 'hud-red [--edge:rgb(255_59_78/0.6)] [--fill:#160a0e]' : 'hud-dim [--fill:#0c1117]'}`}>
                  <Avatar color={SEAT_COLORS[i % SEAT_COLORS.length]} size="md" />
                  <span className="title num w-7 text-xl text-frost-dim">{i + 1}.</span>
                  <span className="title min-w-0 flex-1 truncate text-xl">{r.address === address ? 'You' : shortAddress(r.address)}</span>
                  <span className="title num text-xl text-blood">
                    {r.rating.toLocaleString()} <span className="text-base">SR</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-center text-xs text-frost-faint">SR: 1000 to start, +30 a win, +10 a crossing, +5 a match.</p>
          </section>
        </>
      ) : (
        <section className="panel p-4">
          {history.length === 0 ? (
            <p className="py-6 text-center text-frost-dim">Your matches will show here.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {history.slice(0, 50).map((h) => (
                <li key={h.at} className={`hud hud-sm flex items-center gap-3 px-4 py-2.5 ${h.won ? '[--fill:#0b2a31]' : 'hud-dim [--fill:#0c1117]'}`}>
                  <div className="min-w-0 flex-1">
                    <div className={`title text-lg ${h.won ? 'text-glass' : h.survived ? 'text-frost' : 'text-blood'}`}>
                      {h.won ? 'Won' : h.survived ? 'Crossed, lost' : h.left ? 'Left early' : 'Shattered'}
                      <span className="ml-2 text-sm text-frost-dim">{h.imposter ? 'as imposter' : 'as crew'}</span>
                    </div>
                    <div className="text-sm text-frost-faint">
                      {h.mode === 'chain' ? 'On-chain' : 'Practice'} · {new Date(h.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>
                  <span className="title num flex items-center gap-1 text-lg text-gold">
                    +{h.coins} <CoinIcon className="size-4" />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {contract && (
            <a className="mt-4 flex items-center justify-center gap-1.5 text-sm font-semibold text-glass" href={addressUrl(net, contract)} target="_blank" rel="noreferrer">
              Every on-chain match on {NETWORKS[net].short} <ExternalLink className="size-3.5" />
            </a>
          )}
        </section>
      )}
    </Page>
  )
}
