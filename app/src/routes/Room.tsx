import { Bot, Copy, Crown, RefreshCw, Share2 } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Page } from '../components/Page'
import { createRoom, isEmptySeat, joinRoom, leaveRoom, openRooms, readRoom, seatOf, startRoom, STAGE, type OpenRoom, type RoomView } from '../chain/rooms'
import { shortAddress, useSession } from '../chain/session'
import { useChain } from '../chain/store'
import { NETWORKS } from '../chain/networks'
import { publicClient } from '../chain/wallet'
import { SEAT_COLORS } from '../game/data'

const ChainSheet = lazy(() => import('../chain/ChainSheet').then((m) => ({ default: m.ChainSheet })))

/** Rooms for friends: open one and share the link, or join one that's waiting. Empty seats are bots. */
export default function Room() {
  const { id } = useParams()
  const { wallet, connect } = useChain()
  const kind = useSession((s) => s.kind)
  const [picking, setPicking] = useState(false)

  // A returning game wallet reconnects by itself.
  useEffect(() => {
    if (!wallet && kind === 'game') void connect('game')
  }, [wallet, kind, connect])

  return (
    <>
      {id ? <Lobby id={id} onPick={() => setPicking(true)} /> : <Hub onPick={() => setPicking(true)} />}
      {picking && (
        <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-3">
          <Suspense fallback={null}>
            <ChainSheet onClose={() => setPicking(false)} done="Back to rooms" />
          </Suspense>
        </div>
      )}
    </>
  )
}

function useAct() {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const act = async (what: string, f: () => Promise<unknown>) => {
    setBusy(what)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  return { busy, error, act }
}

const ago = (s: number) => (s < 60 ? 'just now' : `${Math.floor(s / 60)}m ago`)

/** Create a room, or pick one of the lobbies waiting for players. */
function Hub({ onPick }: { onPick: () => void }) {
  const nav = useNavigate()
  const wallet = useChain((s) => s.wallet)
  const net = useSession((s) => s.net)
  const { busy, error, act } = useAct()
  const [rooms, setRooms] = useState<OpenRoom[] | null>(null)
  const [live, setLive] = useState<OpenRoom[]>([])
  const [failed, setFailed] = useState(false)
  const address = wallet?.address

  const load = useCallback(async () => {
    try {
      const { open, mine } = await openRooms(net, address)
      setRooms(open)
      setLive(mine)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [net, address])

  useEffect(() => {
    setRooms(null)
    void load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])

  const me = wallet?.address.toLowerCase()
  const create = () => (wallet ? act('create', async () => nav(`/room/${await createRoom(wallet)}`)) : onPick())
  const join = (room: OpenRoom) => {
    if (!wallet) return onPick()
    if (room.players.some((p) => p.toLowerCase() === me)) return nav(`/room/${room.id}`)
    void act(`join-${room.id}`, async () => {
      await joinRoom(wallet, room.id)
      nav(`/room/${room.id}`)
    })
  }

  return (
    <Page title="Rooms">
      {live.map((r) => (
        <section key={String(r.id)} className="panel flex items-center gap-3 p-4 [--fill:#0b2a31]">
          <div className="min-w-0 flex-1">
            <div className="title text-lg text-glass">Your match is still on</div>
            <div className="text-sm text-frost-dim">Room {String(r.id)} · pick up where you left off</div>
          </div>
          <Button kind="primary" onClick={() => nav(`/match?mode=room&id=${r.id}`)} className="title shrink-0">
            Rejoin
          </Button>
        </section>
      ))}
      <section className="panel flex flex-col gap-3 p-5">
        <h2 className="title text-2xl">Open a room</h2>
        <p className="text-frost-dim">Up to four players on {NETWORKS[net].short}. Share the link or wait for someone to join; empty seats are played by the contract. Nobody, not even the host, can see the bridge or who is bluffing.</p>
        <Button kind="primary" size="lg" glow disabled={!!busy} onClick={create} className="title text-xl">
          {busy === 'create' ? 'Opening…' : wallet ? 'Create a room' : 'Choose a wallet to create'}
        </Button>
      </section>

      <section className="panel flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="title text-2xl">Join a room</h2>
          <button aria-label="Refresh" onClick={() => void load()} className="hud hud-sm hud-dim grid size-10 place-items-center text-glass [--fill:#0c1117]">
            <RefreshCw className="size-4" />
          </button>
        </div>
        {error && <p className="px-1 text-[#ff7380]">{error}</p>}
        {rooms === null && !failed && <p className="py-5 text-center text-frost-dim">Looking for open rooms…</p>}
        {failed && rooms === null && <p className="py-5 text-center text-frost-dim">The network didn't answer. Trying again…</p>}
        {rooms?.length === 0 && <p className="py-5 text-center text-frost-dim">No rooms waiting right now. Create one and share the link.</p>}
        <ul className="flex flex-col gap-2">
          {rooms?.map((r) => {
            const seated = r.players.some((p) => p.toLowerCase() === me)
            return (
              <li key={String(r.id)} className={`hud hud-sm flex items-center gap-3 py-2.5 pr-2.5 pl-3.5 ${seated ? '[--fill:#0b3a41]' : 'hud-dim [--fill:#0c1117]'}`}>
                <div className="min-w-0 flex-1">
                  <div className="title flex items-center gap-2 text-lg">
                    Room {String(r.id)}
                    <span className="flex gap-1" aria-label={`${4 - r.free} of 4 seats taken`}>
                      {r.players.map((p, s) => (
                        <span key={s} className={`size-2.5 rounded-full ${isEmptySeat(p) ? 'border border-frost-faint/60' : ''}`} style={isEmptySeat(p) ? undefined : { background: SEAT_COLORS[s] }} />
                      ))}
                    </span>
                  </div>
                  <div className="truncate text-sm text-frost-faint">
                    {r.host.toLowerCase() === me ? 'Your room' : `Host ${shortAddress(r.host)}`} · {r.free} free · {ago(r.age)}
                  </div>
                </div>
                <Button kind={seated ? 'secondary' : 'primary'} disabled={!!busy} onClick={() => join(r)} className="title shrink-0">
                  {busy === `join-${r.id}` ? 'Joining…' : seated ? 'Open' : 'Join'}
                </Button>
              </li>
            )
          })}
        </ul>
      </section>
    </Page>
  )
}

/** One room: the seats fill, the host starts, and everyone seated moves to the bridge. */
function Lobby({ id, onPick }: { id: string; onPick: () => void }) {
  const nav = useNavigate()
  const wallet = useChain((s) => s.wallet)
  const net = useSession((s) => s.net)
  const [room, setRoom] = useState<RoomView | null>(null)
  const [missing, setMissing] = useState(false)
  const [copied, setCopied] = useState(false)
  const { busy, error, act } = useAct()

  useEffect(() => {
    let stop = false
    // Anyone can look at a room; only a wallet can sit down.
    const reader = wallet ?? { pub: publicClient(net), net }
    const tick = async () => {
      try {
        const r = await readRoom(reader, BigInt(id))
        if (stop) return
        setMissing(isEmptySeat(r.players[0]))
        setRoom(r)
        if (wallet && r.stage >= STAGE.Playing && r.stage < STAGE.Done && seatOf(r, wallet.address) >= 0) nav(`/match?mode=room&id=${id}`, { replace: true })
      } catch {
        // Slow node; the next tick tries again.
      }
    }
    void tick()
    const t = setInterval(tick, 2500)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [id, wallet, net, nav])

  const link = `${location.origin}/room/${id}`
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Shatter', text: 'Cross the glass with me. One of us is lying.', url: link })
      else {
        await navigator.clipboard.writeText(link)
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      }
    } catch {
      // Share sheet dismissed.
    }
  }

  const mine = room && wallet ? seatOf(room, wallet.address) : -1
  const free = room ? room.players.filter(isEmptySeat).length : 0
  const host = mine === 0
  const humans = room ? 4 - free : 0

  if (missing)
    return (
      <Page title={`Room ${id}`}>
        <section className="panel flex flex-col gap-3 p-5 text-center">
          <p className="text-frost-dim">There's no room {id} on {NETWORKS[net].short}. The link may be for the other network, or the room was never opened.</p>
          <Button kind="primary" onClick={() => nav('/room')}>
            See open rooms
          </Button>
        </section>
      </Page>
    )

  return (
    <Page title={`Room ${id}`}>
      <section className="panel flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="title text-lg">Invite your crew</div>
          <div className="num truncate text-sm text-frost-dim">{link}</div>
        </div>
        <Button onClick={share} icon={'share' in navigator ? <Share2 className="size-4" /> : <Copy className="size-4" />}>
          {copied ? 'Copied' : 'Share'}
        </Button>
      </section>

      <section className="grid grid-cols-2 gap-3">
        {(room?.players ?? Array(4).fill('0x0000000000000000000000000000000000000000')).map((p, s) => {
          const empty = isEmptySeat(p)
          return (
            <div key={s} className={`hud flex flex-col items-center gap-2 px-3 py-4 text-center ${s === mine ? '[--fill:#0b3a41]' : empty ? 'hud-dim [--fill:#0c1117]' : '[--fill:#08161b]'}`}>
              {empty ? (
                <span className="grid size-11 place-items-center text-frost-faint">
                  <Bot className="size-7" />
                </span>
              ) : (
                <Avatar color={SEAT_COLORS[s]} size="md" />
              )}
              <div className="title flex items-center gap-1.5 text-lg">
                {s === 0 && !empty && <Crown className="size-4 text-gold" />}
                {empty ? 'Open seat' : s === mine ? 'You' : shortAddress(p)}
              </div>
              <div className="text-xs text-frost-faint">{empty ? 'A bot plays if nobody joins' : s === 0 ? 'Host' : 'Seated'}</div>
            </div>
          )
        })}
      </section>

      {error && <p className="text-center text-[#ff7380]">{error}</p>}
      {!room ? (
        <p className="text-center text-frost-dim">Reading the room…</p>
      ) : room.stage === STAGE.Done ? (
        <p className="text-center text-frost-dim">This match is over.</p>
      ) : room.stage !== STAGE.Lobby ? (
        <p className="text-center text-frost-dim">{mine >= 0 ? 'Starting…' : 'This match has already started.'}</p>
      ) : !wallet ? (
        <Button kind="primary" size="xl" glow onClick={onPick}>
          Choose a wallet to sit down
        </Button>
      ) : mine < 0 ? (
        <Button kind="primary" size="xl" glow disabled={!!busy || free === 0} onClick={() => act('join', () => joinRoom(wallet, BigInt(id)))}>
          {busy === 'join' ? 'Taking a seat…' : free === 0 ? 'Room full' : 'Take a seat'}
        </Button>
      ) : host ? (
        <>
          <Button kind="primary" size="xl" glow disabled={!!busy} onClick={() => act('start', () => startRoom(wallet, BigInt(id)))}>
            {busy === 'start' ? 'Building the bridge…' : humans === 1 ? 'Start with 3 bots' : `Start · ${humans} players${free ? ` + ${free} ${free === 1 ? 'bot' : 'bots'}` : ''}`}
          </Button>
          <p className="-mt-1 text-center text-sm text-frost-faint">Everyone seated moves to the bridge together. Each turn has a 2-minute timer on-chain.</p>
        </>
      ) : (
        <p className="title text-center text-xl text-frost-dim">Waiting for the host to start</p>
      )}
      {wallet && room?.stage === STAGE.Lobby && mine >= 0 && (
        <Button
          kind="ghost"
          disabled={!!busy}
          onClick={() =>
            act('leave', async () => {
              await leaveRoom(wallet, BigInt(id))
              nav('/room', { replace: true })
            })
          }
        >
          {busy === 'leave' ? 'Leaving…' : host ? (humans > 1 ? 'Leave · the next player hosts' : 'Close the room') : 'Leave the room'}
        </Button>
      )}
    </Page>
  )
}
