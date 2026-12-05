"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useWalletClient, useWriteContract } from "wagmi";
import { shatterContract, STATE_NAMES, decodeAdvice, type Advice } from "@/lib/contract";
import { userDecryptBool } from "@/lib/decrypt";
import { BrowserProvider } from "ethers";

type GameSnapshot = {
  players: readonly `0x${string}`[];
  state: number;
  currentRow: number;
  stake: bigint;
  filled: number;
  crossed: boolean;
  finalized: boolean;
  accusedSeat: number;
};

async function readSnapshot(pc: NonNullable<ReturnType<typeof usePublicClient>>, id: bigint): Promise<GameSnapshot> {
  const [players, state, row, stake, filled, crossed, finalized, accused] = await Promise.all([
    pc.readContract({ ...shatterContract(), functionName: "getPlayers", args: [id] }) as Promise<readonly `0x${string}`[]>,
    pc.readContract({ ...shatterContract(), functionName: "getState", args: [id] }) as Promise<number>,
    pc.readContract({ ...shatterContract(), functionName: "getCurrentRow", args: [id] }) as Promise<number>,
    pc.readContract({ ...shatterContract(), functionName: "getStake", args: [id] }) as Promise<bigint>,
    pc.readContract({ ...shatterContract(), functionName: "getFilled", args: [id] }) as Promise<number>,
    pc.readContract({ ...shatterContract(), functionName: "isCrossed", args: [id] }) as Promise<boolean>,
    pc.readContract({ ...shatterContract(), functionName: "isFinalized", args: [id] }) as Promise<boolean>,
    pc.readContract({ ...shatterContract(), functionName: "getAccusedSeat", args: [id] }) as Promise<number>,
  ]);
  return { players, state, currentRow: Number(row), stake, filled: Number(filled), crossed, finalized, accusedSeat: Number(accused) };
}

async function readAdviceRow(pc: NonNullable<ReturnType<typeof usePublicClient>>, id: bigint, row: number) {
  const out: Record<number, Advice> = {};
  for (let seat = 1; seat <= 3; seat++) {
    const v = (await pc.readContract({
      ...shatterContract(),
      functionName: "getAdvice",
      args: [id, row, seat],
    })) as number;
    out[seat] = decodeAdvice(Number(v));
  }
  return out;
}

export function GameView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const pc = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [advice, setAdvice] = useState<Record<number, Advice>>({});
  const [err, setErr] = useState<string | null>(null);

  const seat = useMemo(() => {
    if (!snap || !address) return null;
    const i = snap.players.findIndex((a) => a?.toLowerCase() === address.toLowerCase());
    return i < 0 ? null : i;
  }, [snap, address]);

  const role = seat === null ? "spectator" : seat === 0 ? "jumper" : "teammate";

  useEffect(() => {
    if (!pc) return;
    let stop = false;
    let lastAdviseKey: string | null = null;
    const tick = async () => {
      try {
        const s = await readSnapshot(pc, id);
        if (!stop) setSnap(s);
        if (s.state === 1 || s.state === 2 || s.state === 3) {
          const a = await readAdviceRow(pc, id, s.currentRow);
          if (!stop) setAdvice(a);
        }
        // Trigger bot advice once per row. Idempotent server-side.
        if (s.state === 1) {
          const key = `${id.toString()}:${s.currentRow}`;
          if (lastAdviseKey !== key) {
            lastAdviseKey = key;
            fetch("/api/bots/advise", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ gameId: id.toString() }),
            }).catch(() => {});
          }
        }
      } catch (e) {
        if (!stop) setErr(e instanceof Error ? e.message : String(e));
      }
    };
    tick();
    const h = setInterval(tick, 3000);
    return () => {
      stop = true;
      clearInterval(h);
    };
  }, [pc, id]);

  if (!address) {
    return <div className="mx-auto max-w-xl p-6 text-sm text-[#a9bcd9]">Connect your wallet to see this game.</div>;
  }
  if (!snap) {
    return <div className="mx-auto max-w-xl p-6 text-sm text-[#a9bcd9]">Loading game {id.toString()}…</div>;
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4 text-sm text-[#eaf1ff]">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Game #{id.toString()}</span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">State: {STATE_NAMES[snap.state] ?? snap.state}</span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">Row {snap.currentRow + 1}/6</span>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
          Seat: {seat === null ? "observer" : `#${seat}${role === "jumper" ? " (jumper)" : ""}`}
        </span>
      </div>

      {snap.state === 0 ? (
        <LobbyPanel id={id} snap={snap} writeContractAsync={writeContractAsync} />
      ) : null}

      {snap.state >= 1 && snap.state <= 3 ? (
        <>
          {role === "teammate" && seat ? (
            <TeammatePanel
              id={id}
              seat={seat}
              snap={snap}
              advice={advice}
              pc={pc}
              writeContractAsync={writeContractAsync}
              walletAddress={walletClient?.account?.address as `0x${string}` | undefined}
            />
          ) : null}
          {role === "jumper" ? (
            <JumperPlain id={id} snap={snap} advice={advice} writeContractAsync={writeContractAsync} />
          ) : null}
        </>
      ) : null}

      {snap.state >= 4 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-[#a9bcd9]">
          Round {snap.state === 5 ? "finished" : snap.state === 6 ? "aborted" : "awaiting reveal"}. The Verify panel and POV
          replay land in M6.
        </div>
      ) : null}

      {err ? <div className="rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200">{err}</div> : null}
    </div>
  );
}

function LobbyPanel({
  id,
  snap,
  writeContractAsync,
}: {
  id: bigint;
  snap: GameSnapshot;
  writeContractAsync: ReturnType<typeof useWriteContract>["writeContractAsync"];
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-sm font-medium">Waiting for players</div>
      <div className="mt-1 text-xs text-[#8ea3c2]">{snap.filled} of 4 seats filled.</div>
      <ul className="mt-3 space-y-1 text-xs">
        {snap.players.map((p, i) => (
          <li key={i} className="font-mono text-[#bfd0ea]">
            seat #{i}: {p && p !== "0x0000000000000000000000000000000000000000" ? p : "— empty —"}
          </li>
        ))}
      </ul>
      {snap.filled === 4 ? (
        <button
          onClick={() =>
            writeContractAsync({
              ...shatterContract(),
              functionName: "startGame",
              args: [id],
            })
          }
          className="mt-4 h-10 min-w-[120px] rounded-md bg-[#7fd3e8] px-4 text-sm font-medium text-[#04060e]"
        >
          Start game
        </button>
      ) : null}
    </div>
  );
}

function TeammatePanel({
  id,
  seat,
  snap,
  advice,
  pc,
  walletAddress,
  writeContractAsync,
}: {
  id: bigint;
  seat: number;
  snap: GameSnapshot;
  advice: Record<number, Advice>;
  pc: ReturnType<typeof usePublicClient>;
  walletAddress: `0x${string}` | undefined;
  writeContractAsync: ReturnType<typeof useWriteContract>["writeContractAsync"];
}) {
  const [myRole, setMyRole] = useState<"unknown" | "honest" | "imposter">("unknown");
  const [rows, setRows] = useState<Record<number, boolean | null>>({});
  const [peeks, setPeeks] = useState(2);
  const [peekingRow, setPeekingRow] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);
  const ownedRows = seat === 1 ? [0, 1] : seat === 2 ? [2, 3] : [4, 5];
  const myAdvice: Advice | undefined = advice[seat];
  const alreadyAdvised = myAdvice !== undefined && myAdvice !== "none";

  async function getSigner() {
    const eth = (window as unknown as { ethereum?: unknown }).ethereum;
    if (!eth) throw new Error("No wallet provider");
    const provider = new BrowserProvider(eth as never);
    return provider.getSigner();
  }

  async function revealRole() {
    if (!walletAddress || !pc) return;
    setRoleBusy(true);
    setStatus("Signing to decrypt (one time)…");
    try {
      const handle = (await pc.readContract({
        ...shatterContract(),
        functionName: "getImposterFlag",
        args: [id, seat],
      })) as string;
      const signer = await getSigner();
      const v = await userDecryptBool(handle, shatterContract().address, signer as unknown as import("ethers").Signer, walletAddress);
      setMyRole(v ? "imposter" : "honest");
      setStatus(null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "decrypt failed");
    } finally {
      setRoleBusy(false);
    }
  }

  async function peekAtRow(row: number) {
    if (!walletAddress || !pc || peeks === 0) return;
    setStatus("Decrypting row…");
    try {
      const handle = (await pc.readContract({
        ...shatterContract(),
        functionName: "getPathHandle",
        args: [id, row],
      })) as string;
      const signer = await getSigner();
      const v = await userDecryptBool(handle, shatterContract().address, signer as unknown as import("ethers").Signer, walletAddress);
      setRows((r) => ({ ...r, [row]: v }));
      setPeekingRow(row);
      setPeeks((p) => p - 1);
      setStatus(null);
      setTimeout(() => setPeekingRow(null), 5000);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "decrypt failed");
    }
  }

  async function submitAdvice(side: 0 | 1 | 2) {
    try {
      setStatus("Submitting advice…");
      await writeContractAsync({
        ...shatterContract(),
        functionName: "submitAdvice",
        args: [id, side],
      });
      setStatus(null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "advice failed");
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-sm font-medium">You are seat #{seat}</div>
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px]">
          Your rows: {ownedRows.map((r) => r + 1).join(" and ")}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <div>
          Role:{" "}
          <span className="font-medium">
            {myRole === "unknown" ? "hidden" : myRole === "imposter" ? "IMPOSTER" : "honest"}
          </span>
        </div>
        {myRole === "unknown" ? (
          <button
            onClick={revealRole}
            disabled={roleBusy || !walletAddress}
            className="h-9 min-w-[44px] rounded-md bg-white/10 px-3 text-xs disabled:opacity-40"
          >
            {roleBusy ? "signing…" : "Reveal my role"}
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {ownedRows.map((r) => {
          const v = rows[r];
          const showing = peekingRow === r && v !== null && v !== undefined;
          return (
            <div key={r} className="rounded-md border border-white/10 bg-black/30 p-3">
              <div className="flex items-center justify-between text-xs">
                <span>Row {r + 1}</span>
                <button
                  onClick={() => peekAtRow(r)}
                  disabled={peeks === 0 || !walletAddress || snap.state !== 1}
                  className="h-7 rounded bg-white/10 px-2 text-[11px] disabled:opacity-40"
                >
                  Peek ({peeks} left)
                </button>
              </div>
              <div className="mt-2 text-sm font-medium">
                {showing ? (v ? "RIGHT is safe" : "LEFT is safe") : "hidden"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5">
        <div className="text-xs text-[#a9bcd9]">
          Advice for row {snap.currentRow + 1} (your turn: {alreadyAdvised ? "already advised" : "pending"})
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(
            [
              { label: "Left", side: 0 },
              { label: "Right", side: 1 },
              { label: "Not sure", side: 2 },
            ] as const
          ).map((o) => (
            <button
              key={o.side}
              onClick={() => submitAdvice(o.side)}
              disabled={snap.state !== 1 || alreadyAdvised}
              className="h-11 rounded-md bg-white/10 text-sm disabled:opacity-40"
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {status ? <div className="mt-3 text-[11px] text-[#a9bcd9]">{status}</div> : null}
    </div>
  );
}

function JumperPlain({
  id,
  snap,
  advice,
  writeContractAsync,
}: {
  id: bigint;
  snap: GameSnapshot;
  advice: Record<number, Advice>;
  writeContractAsync: ReturnType<typeof useWriteContract>["writeContractAsync"];
}) {
  const [status, setStatus] = useState<string | null>(null);

  async function doJump(side: 0 | 1) {
    try {
      setStatus("Jumping…");
      await writeContractAsync({
        ...shatterContract(),
        functionName: "jump",
        args: [id, side],
      });
      setStatus("Waiting for resolution. The glass is deciding…");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "jump failed");
    }
  }

  async function doAccuse(seat: number) {
    try {
      setStatus(`Accusing seat ${seat}…`);
      await writeContractAsync({
        ...shatterContract(),
        functionName: "accuse",
        args: [id, seat],
      });
      setStatus(null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "accuse failed");
    }
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-sm font-medium">You are the jumper</div>
      <div className="mt-1 text-xs text-[#8ea3c2]">
        Plain view for M3; cinematic POV ships in M5.
      </div>

      <div className="mt-4 rounded-md border border-white/10 bg-black/30 p-3">
        <div className="text-xs text-[#a9bcd9]">Row {snap.currentRow + 1} advice</div>
        <ul className="mt-2 space-y-1 text-sm">
          {[1, 2, 3].map((s) => (
            <li key={s} className="flex items-center justify-between font-mono text-xs">
              <span>seat #{s}</span>
              <span>{advice[s] ?? "(waiting)"}</span>
            </li>
          ))}
        </ul>
      </div>

      {snap.state === 1 ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => doJump(0)} className="h-12 rounded-md bg-white/10 text-sm">
            Jump LEFT
          </button>
          <button onClick={() => doJump(1)} className="h-12 rounded-md bg-[#7fd3e8] text-sm font-medium text-[#04060e]">
            Jump RIGHT
          </button>
        </div>
      ) : null}

      {snap.state === 2 ? (
        <div className="mt-4 rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
          Waiting for the result of your jump. Anyone can call resolveJump to publish the cleartext.
        </div>
      ) : null}

      {snap.state === 3 ? (
        <div className="mt-4">
          <div className="text-xs text-amber-200">You fell. Accuse an imposter (seat 1-3):</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[1, 2, 3].map((s) => (
              <button
                key={s}
                onClick={() => doAccuse(s)}
                className="h-11 rounded-md bg-white/10 text-sm"
              >
                Accuse #{s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {status ? <div className="mt-3 text-[11px] text-[#a9bcd9]">{status}</div> : null}
    </div>
  );
}
