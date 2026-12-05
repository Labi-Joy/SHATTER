"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useWriteContract, usePublicClient } from "wagmi";
import { parseEther } from "viem";
import { shatterContract, hasShatterAddress } from "@/lib/contract";

export function Lobby() {
  const router = useRouter();
  const { address } = useAccount();
  const pc = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [stake, setStake] = useState("0");
  const [joinId, setJoinId] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const ready = hasShatterAddress();

  async function createGame() {
    if (!address || !pc) return;
    setStatus("Creating game…");
    try {
      const value = parseEther(stake || "0");
      const hash = await writeContractAsync({
        ...shatterContract(),
        functionName: "createGame",
        args: [value],
        value,
      });
      await pc.waitForTransactionReceipt({ hash });
      const nextId = (await pc.readContract({
        ...shatterContract(),
        functionName: "nextGameId",
      })) as bigint;
      setStatus(null);
      router.push(`/game/${nextId.toString()}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "create failed");
    }
  }

  async function joinExisting() {
    if (!joinId || !address || !pc) return;
    try {
      setStatus("Joining…");
      const id = BigInt(joinId);
      const gameStake = (await pc.readContract({
        ...shatterContract(),
        functionName: "getStake",
        args: [id],
      })) as bigint;
      const hash = await writeContractAsync({
        ...shatterContract(),
        functionName: "joinGame",
        args: [id],
        value: gameStake,
      });
      await pc.waitForTransactionReceipt({ hash });
      setStatus(null);
      router.push(`/game/${joinId}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "join failed");
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Would you trust them
        <br />
        with your next step?
      </h1>
      <p className="mt-6 max-w-md text-base leading-7 text-[#a9bcd9]">
        Six rows of glass. One safe pane each. Three teammates who know pieces of the path. One of them is lying.
      </p>

      {!ready ? (
        <div className="mt-8 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">
          No contract address set. Deploy Shatter and populate NEXT_PUBLIC_SHATTER_ADDRESS in frontend/.env.local.
        </div>
      ) : null}

      <div className="mt-10 grid w-full grid-cols-1 gap-3">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
          <div className="text-sm font-medium">Create game</div>
          <div className="mt-1 text-xs text-[#8ea3c2]">
            You take seat 0 (jumper). Share the id so teammates can join.
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              inputMode="decimal"
              className="w-28 rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm"
              placeholder="0"
              aria-label="Stake in ETH"
            />
            <span className="self-center text-xs text-[#8ea3c2]">ETH stake</span>
            <button
              onClick={createGame}
              disabled={!address || isPending || !ready}
              className="ml-auto h-10 min-w-[44px] rounded-md bg-[#7fd3e8] px-4 text-sm font-medium text-[#04060e] disabled:opacity-40"
            >
              {isPending ? "…" : "Create"}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
          <div className="text-sm font-medium">Join with code</div>
          <div className="mt-1 text-xs text-[#8ea3c2]">Take an open seat in an existing game.</div>
          <div className="mt-3 flex gap-2">
            <input
              value={joinId}
              onChange={(e) => setJoinId(e.target.value.trim())}
              inputMode="numeric"
              className="flex-1 rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm"
              placeholder="Game id"
              aria-label="Game id"
            />
            <button
              onClick={joinExisting}
              disabled={!address || !joinId || isPending || !ready}
              className="h-10 min-w-[44px] rounded-md bg-white/10 px-4 text-sm font-medium text-white disabled:opacity-40"
            >
              Join
            </button>
          </div>
        </div>

        <PracticeCard
          address={address}
          ready={ready}
          onStatus={setStatus}
          onCreate={async () => {
            if (!address || !pc) return null;
            const hash = await writeContractAsync({
              ...shatterContract(),
              functionName: "createGame",
              args: [BigInt(0)],
              value: BigInt(0),
            });
            await pc.waitForTransactionReceipt({ hash });
            const nextId = (await pc.readContract({
              ...shatterContract(),
              functionName: "nextGameId",
            })) as bigint;
            return nextId;
          }}
          onRoute={(id) => router.push(`/game/${id.toString()}`)}
        />
      </div>

      {status ? <div className="mt-6 text-xs text-[#a9bcd9]">{status}</div> : null}

      <p className="mt-10 text-[11px] text-[#5f7496]">
        This project is not audited, endorsed or operated by Zama. Use at your own risk.
      </p>
    </div>
  );
}

function PracticeCard({
  address,
  ready,
  onStatus,
  onCreate,
  onRoute,
}: {
  address: `0x${string}` | undefined;
  ready: boolean;
  onStatus: (s: string | null) => void;
  onCreate: () => Promise<bigint | null>;
  onRoute: (id: bigint) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!address) return;
    setBusy(true);
    try {
      onStatus("Creating practice game…");
      const id = await onCreate();
      if (!id) return;
      onStatus("Filling seats with bots…");
      const res = await fetch("/api/bots/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ gameId: id.toString(), count: 3 }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onStatus(`Bots could not join: ${data.error ?? res.statusText}`);
      }
      onRoute(id);
      onStatus(null);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : "practice failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
      <div className="text-sm font-medium">Practice vs bots</div>
      <div className="mt-1 text-xs text-[#8ea3c2]">
        Stake 0. We create a game, 3 bots take the teammate seats, start, and advise each row.
      </div>
      <button
        onClick={run}
        disabled={!address || busy || !ready}
        className="mt-3 h-10 w-full rounded-md bg-white/10 px-4 text-sm font-medium disabled:opacity-40"
      >
        {busy ? "Preparing…" : "Start practice"}
      </button>
    </div>
  );
}
