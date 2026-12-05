"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { parseEther } from "viem";
import { shatterContract, hasShatterAddress } from "@/lib/contract";
import { BridgeScene3D } from "@/components/scene/BridgeScene3D";

type Mode = "practice" | "create" | "join";

export function Hero() {
  const [open, setOpen] = useState(false);
  const [quality, setQuality] = useState<"high" | "medium" | "low">("medium");

  useEffect(() => {
    setQuality(detectQuality());
  }, []);

  return (
    <section className="filmstock relative isolate overflow-hidden" style={{ minHeight: "100dvh" }}>
      {/* Scene background */}
      <div className="absolute inset-0 -z-10">
        <BridgeScene3D quality={quality} />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(4,8,18,0.55) 0%, rgba(4,8,18,0.15) 35%, rgba(4,8,18,0.45) 70%, rgba(4,8,18,0.92) 100%)",
          }}
        />
      </div>

      {/* Top bar */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--green)] shadow-[0_0_12px_rgba(89,255,160,0.9)]" />
          <span className="font-display text-[13px] font-semibold tracking-[0.22em] text-bone/85">
            SHATTER
          </span>
        </div>
        <ConnectButton
          accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
          chainStatus="icon"
          showBalance={false}
        />
      </header>

      {/* Hero stage */}
      <div
        className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-end px-5 pb-[max(140px,22dvh)] pt-24 text-center sm:pb-[max(180px,24dvh)]"
      >
        <h1
          className="hero-title font-display font-semibold text-bone drop-shadow-[0_8px_40px_rgba(0,0,0,0.75)]"
          style={{
            fontSize: "clamp(3.4rem, 15vw, 10.5rem)",
            letterSpacing: "0.04em",
            lineHeight: 0.9,
          }}
        >
          SHATTER
        </h1>
        <p
          className="hero-sub mt-4 max-w-[26ch] font-display text-bone/90"
          style={{
            fontSize: "clamp(1rem, 2.6vw, 1.4rem)",
            fontWeight: 500,
            letterSpacing: "0.01em",
          }}
        >
          Someone is lying. Choose carefully.
        </p>

        <div className="hero-cta mt-9 flex flex-col items-center gap-4">
          <button
            onClick={() => setOpen(true)}
            className="group relative inline-flex h-14 items-center justify-center overflow-hidden rounded-none border border-[color:var(--green)]/50 bg-black/40 px-10 font-display text-[18px] font-semibold tracking-[0.16em] text-[color:var(--green)] backdrop-blur-sm transition hover:border-[color:var(--green)] hover:bg-[color:var(--green)]/10"
            style={{ boxShadow: "0 0 32px rgba(89,255,160,0.18), inset 0 0 12px rgba(89,255,160,0.08)" }}
          >
            BEGIN THE CROSSING
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-[-20%] w-10 skew-x-[-22deg] bg-white/15 transition-transform duration-[1200ms] group-hover:translate-x-[520%]"
            />
          </button>
          <div className="text-[13px] text-bone/70">
            <button
              type="button"
              className="underline-offset-4 hover:text-bone hover:underline"
              onClick={() => {
                setOpen(true);
              }}
            >
              Join with code
            </button>
            <span className="mx-3 text-bone/30">/</span>
            <button
              type="button"
              className="underline-offset-4 hover:text-bone hover:underline"
              onClick={() => {
                setOpen(true);
              }}
            >
              Practice solo
            </button>
          </div>
        </div>
      </div>

      {/* Diegetic footer */}
      <footer className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between px-5 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-8">
        <span className="text-[11px] uppercase tracking-[0.22em] text-bone/55">
          Built on the Zama Protocol
        </span>
        <span className="hidden text-[11px] uppercase tracking-[0.22em] text-bone/40 sm:inline">
          Sepolia · Confidential
        </span>
      </footer>

      {open ? <PlaySheet onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

function PlaySheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { address } = useAccount();
  const pc = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [mode, setMode] = useState<Mode>("practice");
  const [stake, setStake] = useState("0");
  const [joinId, setJoinId] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = hasShatterAddress();

  async function createRound(stakeStr: string): Promise<bigint | null> {
    if (!address || !pc) return null;
    const value = parseEther(stakeStr || "0");
    const hash = await writeContractAsync({
      ...shatterContract(),
      functionName: "createGame",
      args: [value],
      value,
    });
    await pc.waitForTransactionReceipt({ hash });
    return (await pc.readContract({
      ...shatterContract(),
      functionName: "nextGameId",
    })) as bigint;
  }

  async function run() {
    if (!address) {
      setStatus("Connect your wallet first (top-right).");
      return;
    }
    if (!ready) {
      setStatus("Contract address not set in environment.");
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      if (mode === "join") {
        if (!joinId) {
          setStatus("Enter a game code.");
          return;
        }
        const id = BigInt(joinId);
        const gameStake = (await pc!.readContract({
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
        await pc!.waitForTransactionReceipt({ hash });
        router.push(`/game/${id.toString()}`);
        return;
      }

      if (mode === "practice") {
        const id = await createRound("0");
        if (!id) return;
        await fetch("/api/bots/join", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ gameId: id.toString(), count: 3 }),
        });
        router.push(`/game/${id.toString()}`);
        return;
      }

      // create
      const id = await createRound(stake);
      if (!id) return;
      router.push(`/game/${id.toString()}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md border border-white/10 bg-[color:var(--ink-2)] p-6 sm:rounded-none"
        style={{
          paddingBottom: "max(24px, env(safe-area-inset-bottom))",
          boxShadow: "0 -30px 80px rgba(0,0,0,0.6)",
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 h-8 w-8 text-bone/60 hover:text-bone"
        >
          ✕
        </button>
        <h2 className="font-display text-[22px] font-semibold tracking-[0.06em]">Begin the crossing</h2>
        <p className="mt-1 text-[13px] text-bone/60">Pick a mode. Each game is onchain on Sepolia.</p>

        <div className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
          {(
            [
              { key: "practice", label: "Solo vs bots" },
              { key: "create", label: "Create game" },
              { key: "join", label: "Join a code" },
            ] as const
          ).map((o) => (
            <button
              key={o.key}
              onClick={() => setMode(o.key)}
              className={`h-10 border transition ${
                mode === o.key
                  ? "border-[color:var(--green)] text-[color:var(--green)]"
                  : "border-white/10 text-bone/70 hover:border-white/25 hover:text-bone"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        {mode === "create" ? (
          <label className="mt-5 block">
            <div className="text-[11px] uppercase tracking-[0.2em] text-bone/55">Stake per seat (ETH)</div>
            <input
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="mt-2 h-12 w-full border border-white/10 bg-black/40 px-4 font-display text-lg text-bone focus:border-[color:var(--teal)] focus:outline-none"
            />
          </label>
        ) : null}

        {mode === "join" ? (
          <label className="mt-5 block">
            <div className="text-[11px] uppercase tracking-[0.2em] text-bone/55">Game code</div>
            <input
              value={joinId}
              onChange={(e) => setJoinId(e.target.value.trim())}
              inputMode="numeric"
              placeholder="e.g. 7"
              className="mt-2 h-12 w-full border border-white/10 bg-black/40 px-4 font-display text-lg text-bone focus:border-[color:var(--teal)] focus:outline-none"
            />
          </label>
        ) : null}

        {mode === "practice" ? (
          <p className="mt-4 text-[13px] text-bone/65">
            Stake is zero. Three bots take the teammate seats and start the round. You jump; they advise. One of them is
            lying.
          </p>
        ) : null}

        <button
          onClick={run}
          disabled={busy || isPending}
          className="mt-6 h-12 w-full border border-[color:var(--green)] bg-[color:var(--green)]/10 font-display text-[15px] font-semibold tracking-[0.16em] text-[color:var(--green)] transition hover:bg-[color:var(--green)]/20 disabled:opacity-40"
        >
          {busy || isPending ? "PREPARING…" : mode === "join" ? "TAKE A SEAT" : mode === "practice" ? "START" : "CREATE"}
        </button>

        {status ? <div className="mt-3 border border-amber-400/30 bg-amber-400/5 p-3 text-[12px] text-amber-200">{status}</div> : null}
      </div>
    </div>
  );
}

function detectQuality(): "high" | "medium" | "low" {
  if (typeof navigator === "undefined") return "medium";
  const cores = (navigator as unknown as { hardwareConcurrency?: number }).hardwareConcurrency ?? 4;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const narrow = typeof window !== "undefined" && window.innerWidth < 500;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (cores <= 2 || mem <= 2) return "low";
  if (mobile || narrow || cores <= 4) return "medium";
  return "high";
}
