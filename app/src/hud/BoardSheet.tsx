import { Check, X } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { Sheet } from '../components/Sheet'
import { Tag } from '../components/Tag'
import { stepsOfPair } from '../game/rules'
import { STEPS } from '../game/types'
import { useMatchView } from './useMatch'

/** The calls board: who called what, and what it proves. */
export function BoardSheet({ onClose }: { onClose: () => void }) {
  const v = useMatchView()
  const mine: number[] = v.know ? stepsOfPair(v.know.pair) : []
  return (
    <Sheet title="Calls board" subtitle={v.board.sentence} onBack={onClose} wide>
      <div className="flex flex-col gap-4">
        <table className="w-full table-fixed border-separate border-spacing-y-1 text-center">
          <thead>
            <tr>
              <th className="w-16 text-left text-sm font-semibold text-frost-dim">Step</th>
              {v.players.map((p) => (
                <th key={p.seat} className="pb-1">
                  <div className="flex flex-col items-center gap-1">
                    <Avatar color={p.color} size="sm" dead={!v.living.includes(p.seat)} ring={v.board.suspects.find((s) => s.seat === p.seat)?.certainty === 'caught' ? 'blood' : null} />
                    <span className="max-w-full truncate text-sm font-semibold">{p.seat === v.you ? 'You' : p.name}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.board.rows.slice(0, STEPS).map((r) => (
              <tr key={r.step} className={r.step === v.step && v.phase !== 'ended' ? 'bg-white/[0.06]' : ''}>
                <td className="rounded-l-[6px] py-1.5 pl-2 text-left">
                  <span className="num font-semibold">{r.step + 1}</span>
                  {mine.includes(r.step) && <span className="ml-1 text-xs font-semibold text-gold">seen</span>}
                  {r.safe !== null && <div className="text-xs text-frost-faint">{r.safe === 0 ? 'L' : 'R'} held</div>}
                </td>
                {r.calls.map((c, seat) => (
                  <td key={seat} className="py-1.5 last:rounded-r-[6px]">
                    {c === undefined || c === null ? (
                      <span className="text-frost-faint">·</span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-0.5 cut cut-sm px-1.5 py-0.5 text-sm font-bold ${
                          r.verdicts[seat] === 'lie' ? 'bg-blood/20 text-[#ff7380]' : r.verdicts[seat] === 'true' ? 'bg-glass/15 text-glass' : 'bg-white/[0.08]'
                        }`}
                      >
                        {c === 0 ? 'Left' : 'Right'}
                        {r.verdicts[seat] === 'lie' && <X className="size-3.5" />}
                        {r.verdicts[seat] === 'true' && <Check className="size-3.5" />}
                      </span>
                    )}
                    {r.fell.includes(seat) && <div className="text-xs font-semibold text-blood">fell</div>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {v.board.suspects.length > 0 && (
          <ul className="flex flex-col gap-2">
            {v.board.suspects.map((s) => (
              <li key={s.seat} className="field flex items-start gap-3 px-3 py-2.5">
                <Avatar color={v.players[s.seat].color} size="sm" />
                <div className="flex-1">
                  <Tag tone={s.certainty === 'caught' ? 'blood' : 'gold'}>{s.certainty === 'caught' ? 'Caught lying' : 'Suspect'}</Tag>
                  <p className="mt-1 text-frost-dim">{s.reason}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-frost-faint">Each pair of steps (1–2, 3–4, 5–6, 7–8) is seen by exactly one player. Honest players only call what they saw.</p>
      </div>
    </Sheet>
  )
}
