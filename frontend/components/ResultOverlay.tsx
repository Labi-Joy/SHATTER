"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { encodeAbiParameters, formatEther } from "viem";
import { shatterContract, STATE_NAMES } from "@/lib/contract";
import { fetchTimeline, type RoundTimeline } from "@/lib/events";
import { VerifyPanel } from "./VerifyPanel";
import { PovReplay } from "./PovReplay";

type Props = {
  id: bigint;
  state: number;
  crossed: boolean;
  accusedSeat: number;
  players: readonly `0x${string}`[];
};

export function ResultOverlay({ id, state, crossed, accusedSeat, players }: Props) {
  const pc = usePublicClient();
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [path, setPath] = useState<boolean[] | null>(null);
  const [imposter, setImposter] = useState<number>(0);
  const [timeline, setTimeline] = useState<RoundTimeline | null>(null);
  const [balance, setBalance] = useState<bigint>(BigInt(0));
  const [showReplay, setShowReplay] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!pc) return;
    let stop = false;
    const tick = async () => {
      try {
        const [p, i, t, bal] = await Promise.all([
          pc.readContract({ ...shatterContract(), functionName: "getRevealedPath", args: [id] }) as Promise<readonly boolean[]>,
          pc.readContract({ ...shatterContract(), functionName: "getRevealedImposterSeat", args: [id] }) as Promise<number>,
          fetchTimeline(pc, id),
          address
            ? (pc.readContract({ ...shatterContract(), functionName: "balances", args: [address] }) as Promise<bigint>)
            : Promise.resolve(BigInt(0)),
        ]);
        if (stop) return;
        setPath([...p]);
        setImposter(Number(i));
        setTimeline(t);
        setBalance(bal);
      } catch (e) {
        if (!stop) setStatus(e instanceof Error ? e.message : String(e));
      }
    };
    tick();
    const h = setInterval(tick, 5000);
    return () => {
      stop = true;
      clearInterval(h);
    };
  }, [pc, id, address]);

  const outcome = useMemo(() => {
    if (crossed) return "crossed" as const;
    if (accusedSeat && accusedSeat === imposter && imposter) return "accused-correct" as const;
    return "accused-wrong" as const;
  }, [crossed, accusedSeat, imposter]);

  const adviceRecord = useMemo(() => {
    if (!timeline || !path) return null;
    const record: Record<number, { correct: number; total: number }> = {};
    const resolved = new Map(timeline.rows.map((r) => [r.row, r]));
    for (const [rowStr, seats] of Object.entries(timeline.adviceByRowSeat)) {
      const row = Number(rowStr);
      const res = resolved.get(row);
      if (!res) continue;
      const safeSide: 0 | 1 = path[row] ? 1 : 0;
      for (const [seatStr, side] of Object.entries(seats)) {
        if (side === 2) continue;
        const seat = Number(seatStr);
        record[seat] ??= { correct: 0, total: 0 };
        record[seat].total += 1;
        if (side === safeSide) record[seat].correct += 1;
      }
    }
    return record;
  }, [timeline, path]);

  async function doFinalize() {
    if (!pc) return;
    setFinalizing(true);
    setStatus("Fetching cleartext path from relayer…");
    try {
      const handles: `0x${string}`[] = [];
      for (let r = 0; r < 6; r++) {
        const h = (await pc.readContract({
          ...shatterContract(),
          functionName: "getPathHandle",
          args: [id, r],
        })) as `0x${string}`;
        handles.push(h);
      }
      const impHandle = (await pc.readContract({
        ...shatterContract(),
        functionName: "getImposterSeatHandle",
        args: [id],
      })) as `0x${string}`;
      handles.push(impHandle);

      const mod = (await import("@zama-fhe/relayer-sdk/web")) as unknown as {
        initSDK: () => Promise<void>;
        createInstance: (cfg: unknown) => Promise<{
          publicDecrypt: (h: string[]) => Promise<{
            clearValues: Record<string, boolean | bigint | string>;
            abiEncodedClearValues: `0x${string}`;
            decryptionProof: `0x${string}`;
          }>;
        }>;
        SepoliaConfig: unknown;
      };
      await mod.initSDK();
      const inst = await mod.createInstance(mod.SepoliaConfig);
      const res = await inst.publicDecrypt(handles);

      const pathClear: [boolean, boolean, boolean, boolean, boolean, boolean] = [
        Boolean(res.clearValues[handles[0]]),
        Boolean(res.clearValues[handles[1]]),
        Boolean(res.clearValues[handles[2]]),
        Boolean(res.clearValues[handles[3]]),
        Boolean(res.clearValues[handles[4]]),
        Boolean(res.clearValues[handles[5]]),
      ];
      const imp = Number(res.clearValues[handles[6]] ?? 0);

      // Fallback-encode cleartexts if the SDK didn't give us one with this tuple shape.
      const cleartexts =
        res.abiEncodedClearValues ??
        encodeAbiParameters(
          [
            { type: "bool" }, { type: "bool" }, { type: "bool" },
            { type: "bool" }, { type: "bool" }, { type: "bool" },
            { type: "uint8" },
          ],
          [...pathClear, imp],
        );

      setStatus("Submitting finalize…");
      await writeContractAsync({
        ...shatterContract(),
        functionName: "finalize",
        args: [id, pathClear, imp, cleartexts, res.decryptionProof],
      });
      setStatus(null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "finalize failed");
    } finally {
      setFinalizing(false);
    }
  }

  async function doWithdraw() {
    try {
      setStatus("Withdrawing…");
      await writeContractAsync({
        ...shatterContract(),
        functionName: "withdraw",
        args: [],
      });
      setStatus(null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "withdraw failed");
    }
  }

  if (showReplay && timeline && timeline.rows.length > 0) {
    return (
      <div className="flex flex-col gap-3">
        <PovReplay rows={timeline.rows.map((r) => ({ row: r.row, side: r.side, safe: r.safe }))} />
        <button
          onClick={() => setShowReplay(false)}
          className="h-10 rounded-md bg-white/10 text-sm"
        >
          Close replay
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">
          {STATE_NAMES[state] ?? state}
        </div>
        <div className="mt-1 text-xl font-semibold">
          {outcome === "crossed"
            ? "The jumper crossed the bridge."
            : outcome === "accused-correct"
            ? "The imposter was caught."
            : "The imposter got away."}
        </div>
        {imposter ? (
          <div className="mt-1 text-sm text-[#a9bcd9]">Imposter was seat #{imposter}.</div>
        ) : null}
      </div>

      {state === 4 ? (
        <button
          onClick={doFinalize}
          disabled={finalizing}
          className="h-11 rounded-md bg-[#7fd3e8] text-sm font-medium text-[#04060e] disabled:opacity-40"
        >
          {finalizing ? "Finalizing…" : "Finalize (publish reveal)"}
        </button>
      ) : null}

      {adviceRecord ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">Advice record</div>
          <ul className="mt-2 space-y-1 text-xs">
            {[1, 2, 3].map((s) => {
              const r = adviceRecord[s];
              return (
                <li key={s} className="flex justify-between font-mono">
                  <span>seat #{s}</span>
                  <span>
                    {r ? `${r.correct} of ${r.total} correct` : "no advice"}
                    {s === imposter ? " (imposter)" : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {address && balance > BigInt(0) ? (
        <div className="rounded-xl border border-[#7ff0aa]/30 bg-[#7ff0aa]/10 p-4">
          <div className="text-sm">You can withdraw {formatEther(balance)} ETH.</div>
          <button
            onClick={doWithdraw}
            className="mt-2 h-11 w-full rounded-md bg-[#7ff0aa] text-sm font-medium text-[#04060e]"
          >
            Withdraw
          </button>
        </div>
      ) : null}

      {timeline && timeline.rows.length > 0 ? (
        <button
          onClick={() => setShowReplay(true)}
          className="h-11 rounded-md border border-white/10 bg-white/5 text-sm"
        >
          Watch POV replay
        </button>
      ) : null}

      {path && imposter && timeline ? (
        <VerifyPanel path={path} imposterSeat={imposter} timeline={timeline} />
      ) : null}

      {/* roster for context */}
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-[#a9bcd9]">
        <div className="mb-1 text-[10px] uppercase tracking-widest text-[#8ea3c2]">Seats</div>
        <ul className="space-y-0.5 font-mono">
          {players.map((p, i) => (
            <li key={i} className={i === imposter ? "text-amber-200" : ""}>
              #{i} {p}
              {i === imposter ? " ← imposter" : ""}
            </li>
          ))}
        </ul>
      </div>

      {status ? <div className="rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200">{status}</div> : null}
    </div>
  );
}
