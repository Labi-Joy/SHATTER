import { Lock, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '../components/Button'
import { Page } from '../components/Page'

const CARDS = [
  { art: '/art/how-stake.webp', title: 'Connect & play', text: 'A game wallet is made for you. Gas is on us.' },
  { art: '/art/how-panes.webp', title: '2 revealed panes per player', text: 'You see the safe side of two steps. Nobody else does.' },
  { art: '/art/how-trust.webp', title: 'Trust or betray', text: 'Call a side, jump together. Anyone can lie.' },
  { art: '/art/how-random.webp', title: 'Verified on-chain randomness', text: 'The bridge is random, encrypted, and proven.' },
]

/** The rules as four cards, from the reference, then the full detail below for anyone who wants it. */
export default function How() {
  const nav = useNavigate()
  return (
    <Page title="How to play">
      <p className="title -mt-3 text-center text-xl text-glass">On-chain fairness rules</p>
      <div className="grid grid-cols-2 gap-3">
        {CARDS.map((c, i) => (
          <article key={c.title} className={`panel flex flex-col overflow-hidden ${i === 2 ? 'danger' : ''}`}>
            <h2 className="title min-h-[3.3rem] px-3 pt-3 text-center text-lg leading-tight">
              {i + 1}. {c.title}
            </h2>
            <img src={c.art} alt="" className="aspect-[4/5] w-full object-cover" draggable={false} />
            <p className="px-3 py-2.5 text-center text-sm text-frost-dim">{c.text}</p>
          </article>
        ))}
      </div>

      <section className="panel flex flex-col gap-3 p-5">
        <h2 className="title text-2xl">The rules</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-frost-dim marker:text-glass">
          <li>Eight steps of glass. Each has a left and a right pane: one holds, the other shatters.</li>
          <li>Each player saw the safe side of one pair of steps: 1–2, 3–4, 5–6 or 7–8. Each pair is seen by exactly one player.</li>
          <li>Before each step anyone can call a side. Then everyone jumps at once, in secret.</li>
          <li>A call means “I saw this pane.” Nobody is dealt a role. Call a pane you never saw (a bluff) or call your own pane wrong (a lie), and you are an imposter. Several players can be, or none.</li>
          <li>Staying quiet is always honest. Two players claiming the same pair? At least one of them is bluffing.</li>
          <li>The honest players who cross share the pot. But if an imposter crosses with at most one honest player, the imposters take it instead.</li>
          <li>Nobody bluffed or lied? There is no imposter, and everyone who crosses wins.</li>
        </ul>
      </section>

      <section className="panel flex flex-col gap-3 p-5">
        <h2 className="title text-2xl">Why nobody can cheat</h2>
        {[
          ['The bridge', 'encrypted random bits. Not even the contract owner can read them.'],
          ['Your panes', 'only your wallet can decrypt them.'],
          ['Your bluffs', 'only the contract can tell a bluff from a true call, until the end. Then it names every imposter, with a proof.'],
          ['Every jump', 'sealed until everyone lands, so nobody can copy the player who knows.'],
        ].map(([a, b]) => (
          <p key={a} className="flex gap-3 text-frost-dim">
            <Lock className="mt-1 size-4 shrink-0 text-glass" />
            <span>
              <span className="font-semibold text-frost">{a}:</span> {b}
            </span>
          </p>
        ))}
        <p className="flex gap-3 text-frost-dim">
          <ShieldCheck className="mt-1 size-4 shrink-0 text-glass" />
          Every result is decrypted with a proof the contract checks, so anyone can verify who fell and why.
        </p>
      </section>

      <Button kind="primary" size="xl" glow onClick={() => nav('/')}>
        Got it
      </Button>
    </Page>
  )
}
