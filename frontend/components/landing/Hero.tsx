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
    <section
      className="relative isolate overflow-hidden"
      style={{ minHeight: "100dvh", background: "#020309" }}
    >
      {/* Scene */}
      <div className="absolute inset-0 -z-10">
        <BridgeScene3D quality={quality} />
        {/* Dark gradient wash for text legibility */}
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(2,3,9,0.78) 0%, rgba(2,3,9,0.25) 25%, rgba(2,3,9,0.15) 55%, rgba(2,3,9,0.7) 88%, rgba(2,3,9,0.98) 100%)",
          }}
        />
      </div>

      {/* Cinematic letterbox — reads as film stock and hides the lower edge of the deck */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-black"
        style={{ height: "7vh", minHeight: 36, maxHeight: 80 }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-black"
        style={{ height: "9vh", minHeight: 44, maxHeight: 96 }}
      />

      {/* Film grain / scanline overlay */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-20 opacity-[0.14] mix-blend-overlay"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.4) 0, rgba(255,255,255,0.4) 1px, transparent 1px, transparent 3px)",
        }}
      />

      {/* Top brand strip */}
      <header className="absolute inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-5 sm:px-8 sm:py-6">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--green)]"
            style={{ boxShadow: "0 0 14px rgba(89,255,160,0.9)" }}
          />
          <span className="font-display text-[12px] font-semibold tracking-[0.3em] text-bone/80">
            SHATTER
          </span>
        </div>
        <ConnectButton
          accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
          chainStatus="icon"
          showBalance={false}
        />
      </header>

      {/* Hero content */}
      <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-end px-5 pb-[clamp(110px,16dvh,180px)] pt-28 text-center">
        <TitleCard />
        <p
          className="hero-sub mt-5 max-w-[22ch] font-display text-bone/85"
          style={{
            fontSize: "clamp(1rem, 2.4vw, 1.35rem)",
            fontWeight: 500,
            letterSpacing: "0.015em",
          }}
        >
          Someone is lying. Choose carefully.
        </p>

        <div className="hero-cta mt-10 flex flex-col items-center gap-5">
          <button
            onClick={() => setOpen(true)}
            className="group relative inline-flex h-14 items-center justify-center overflow-hidden border px-12 font-display text-[16px] font-semibold tracking-[0.2em] transition-colors"
            style={{
              color: "var(--green)",
              borderColor: "rgba(89,255,160,0.55)",
              background: "rgba(0,0,0,0.42)",
              backdropFilter: "blur(6px)",
              boxShadow: "0 0 40px rgba(89,255,160,0.22), inset 0 0 20px rgba(89,255,160,0.08)",
            }}
          >
            <span className="relative z-10">BEGIN THE CROSSING</span>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-[-20%] w-16 skew-x-[-22deg] bg-white/15 transition-transform duration-[1300ms] group-hover:translate-x-[540%]"
            />
          </button>
          <div className="flex items-center gap-3 text-[12px] uppercase tracking-[0.18em] text-bone/55">
            <button
              type="button"
              className="transition hover:text-bone"
              onClick={() => setOpen(true)}
            >
              Join with code
            </button>
            <span aria-hidden className="h-3 w-px bg-bone/25" />
            <button
              type="button"
              className="transition hover:text-bone"
              onClick={() => setOpen(true)}
            >
              Practice solo
            </button>
          </div>
        </div>
      </div>

      {/* Diegetic footer inside the bottom letterbox */}
      <div className="absolute inset-x-0 bottom-0 z-40 flex items-end justify-between px-5 pb-[max(10px,env(safe-area-inset-bottom))] sm:px-8" style={{ height: "9vh", minHeight: 44, maxHeight: 96 }}>
        <span className="pb-2 text-[10px] uppercase tracking-[0.3em] text-bone/55 sm:text-[11px]">
          Built on the Zama Protocol
        </span>
        <span className="hidden pb-2 text-[11px] uppercase tracking-[0.3em] text-bone/40 sm:inline">
          Sepolia · Confidential
        </span>
      </div>

      {open ? <PlaySheet onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

// Large wordmark with a subtle diagonal shatter line slicing through it.
function TitleCard() {
  return (
    <div className="relative">
      <h1
        className="hero-title font-display font-semibold text-bone"
        style={{
          fontSize: "clamp(3.2rem, 15vw, 10.5rem)",
          letterSpacing: "0.03em",
          lineHeight: 0.9,
          textShadow: "0 8px 50px rgba(0,0,0,0.9), 0 2px 0 rgba(255,255,255,0.03)",
        }}
      >
        SHATTER
      </h1>
      {/* Shatter diagonal crack across the wordmark */}
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="crack" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="rgba(220,240,255,0)" />
            <stop offset="0.3" stopColor="rgba(220,240,255,0.65)" />
            <stop offset="0.5" stopColor="rgba(220,240,255,0.95)" />
            <stop offset="0.7" stopColor="rgba(220,240,255,0.65)" />
            <stop offset="1" stopColor="rgba(220,240,255,0)" />
          </linearGradient>
        </defs>
        <path d="M-2 68 L18 56 L30 62 L48 48 L62 60 L80 50 L102 58" stroke="url(#crack)" strokeWidth="0.35" fill="none" />
      </svg>
    </div>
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
      setStatus("Contract address not set.");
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md border border-white/10 bg-[#0a131f] p-6"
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
        <h2 className="font-display text-[22px] font-semibold tracking-[0.05em]">Begin the crossing</h2>
        <p className="mt-1 text-[13px] text-bone/55">Pick a mode. Each round is onchain on Sepolia.</p>

        <div className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
          {(
            [
              { key: "practice", label: "Solo vs bots" },
              { key: "create", label: "Create" },
              { key: "join", label: "Join a code" },
            ] as const
          ).map((o) => (
            <button
              key={o.key}
              onClick={() => setMode(o.key)}
              className="h-10 border transition"
              style={
                mode === o.key
                  ? { borderColor: "var(--green)", color: "var(--green)" }
                  : { borderColor: "rgba(255,255,255,0.08)", color: "rgba(240,242,245,0.7)" }
              }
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
          className="mt-6 h-12 w-full border font-display text-[15px] font-semibold tracking-[0.18em] transition disabled:opacity-40"
          style={{
            color: "var(--green)",
            borderColor: "var(--green)",
            background: "rgba(89,255,160,0.1)",
          }}
        >
          {busy || isPending ? "PREPARING…" : mode === "join" ? "TAKE A SEAT" : mode === "practice" ? "START" : "CREATE"}
        </button>

        {status ? (
          <div className="mt-3 border border-amber-400/30 bg-amber-400/5 p-3 text-[12px] text-amber-200">{status}</div>
        ) : null}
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
