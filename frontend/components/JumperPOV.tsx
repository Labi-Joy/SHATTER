"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePublicClient, useWriteContract } from "wagmi";
import { encodeAbiParameters } from "viem";
import { BridgeScene } from "./pov/BridgeScene";
import { shatterContract } from "@/lib/contract";

type Advice = "left" | "right" | "unsure" | "none";

type Snapshot = {
  state: number;
  currentRow: number;
  accusedSeat: number;
  crossed: boolean;
};

type Props = {
  id: bigint;
  snap: Snapshot;
  advice: Record<number, Advice>;
};

// Mode state (kept small + explicit so it maps clearly to BridgeScene)
type SceneMode = "ready" | "deciding" | "safe" | "shatter" | "crossed" | "idle";

export function JumperPOV({ id, snap, advice }: Props) {
  const pc = usePublicClient();
  const { writeContractAsync } = useWriteContract();
  const [mode, setMode] = useState<SceneMode>("idle");
  const [lastSide, setLastSide] = useState<0 | 1 | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Map chain state → scene mode, keeping the dramatic "deciding → safe/shatter"
  // transition driven by resolveJump auto-firing from the client.
  useEffect(() => {
    if (snap.state === 0) setMode("idle");
    else if (snap.state === 1) {
      // In progress, no pending jump → wait for input or safe-settled animation
      setMode((m) => (m === "safe" ? "safe" : "ready"));
    } else if (snap.state === 2) setMode("deciding");
    else if (snap.state === 3) setMode("shatter");
    else if (snap.state >= 4 && snap.crossed) setMode("crossed");
  }, [snap.state, snap.crossed]);

  // Auto-resolve pending jumps by fetching the public cleartext and
  // calling resolveJump. Non-blocking; the contract is idempotent on retries
  // via its state check.
  const resolvingRef = useRef<string | null>(null);
  const autoResolve = useCallback(async () => {
    if (!pc || snap.state !== 2) return;
    const key = `${id.toString()}:${snap.currentRow}`;
    if (resolvingRef.current === key) return;
    resolvingRef.current = key;
    try {
      const handle = (await pc.readContract({
        ...shatterContract(),
        functionName: "getPendingSafeHandle",
        args: [id],
      })) as `0x${string}`;

      // Lazy-load the relayer SDK (shared with user-decrypt path).
      const mod = (await import("@zama-fhe/relayer-sdk/web")) as unknown as {
        initSDK: () => Promise<void>;
        createInstance: (cfg: unknown) => Promise<{
          publicDecrypt: (h: string[]) => Promise<Record<string, boolean | bigint | string>>;
        }>;
        SepoliaConfig: unknown;
      };
      await mod.initSDK();
      const inst = await mod.createInstance(mod.SepoliaConfig);
      // Note: publicDecrypt in the SDK may return just values; the KMS proof
      // must come from the same call shape. If your deployed SDK version
      // changes this signature, adapt here.
      const res = (await (inst as unknown as {
        publicDecrypt: (h: string[]) => Promise<{
          abiEncodedClearValues: `0x${string}`;
          decryptionProof: `0x${string}`;
        }>;
      }).publicDecrypt([handle]));

      const cleartexts = res.abiEncodedClearValues ?? encodeAbiParameters([{ type: "bool" }], [true]);
      await writeContractAsync({
        ...shatterContract(),
        functionName: "resolveJump",
        args: [id, cleartexts, res.decryptionProof],
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "resolve failed");
    }
  }, [id, pc, snap.state, snap.currentRow, writeContractAsync]);

  useEffect(() => {
    if (snap.state === 2) autoResolve();
  }, [snap.state, autoResolve]);

  const onPickSide = useCallback(
    async (side: 0 | 1) => {
      try {
        setStatus(null);
        setLastSide(side);
        await writeContractAsync({
          ...shatterContract(),
          functionName: "jump",
          args: [id, side],
        });
      } catch (e) {
        setStatus(e instanceof Error ? e.message : "jump failed");
      }
    },
    [id, writeContractAsync],
  );

  const onAccuse = useCallback(
    async (seat: number) => {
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
    },
    [id, writeContractAsync],
  );

  const adviceList = useMemo(() => [1, 2, 3].map((s) => ({ seat: s, side: advice[s] ?? "none" })), [advice]);

  return (
    <div className="flex flex-col gap-4">
      <BridgeScene
        row={snap.currentRow}
        mode={mode}
        lastSide={lastSide}
        canJump={snap.state === 1}
        onPickSide={onPickSide}
      />

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="text-[11px] uppercase tracking-widest text-[#8ea3c2]">Advice on row {snap.currentRow + 1}</div>
        <ul className="mt-2 grid grid-cols-3 gap-2 text-xs">
          {adviceList.map((a) => (
            <li key={a.seat} className="rounded-md border border-white/10 bg-black/30 p-2">
              <div className="text-[10px] text-[#8ea3c2]">Seat #{a.seat}</div>
              <div className="font-medium">{a.side === "none" ? "…" : a.side}</div>
            </li>
          ))}
        </ul>
      </div>

      {snap.state === 3 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="text-xs text-amber-200">You fell. Accuse an imposter (seat 1-3):</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[1, 2, 3].map((s) => (
              <button key={s} onClick={() => onAccuse(s)} className="h-11 rounded-md bg-white/10 text-sm">
                Accuse #{s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {status ? <div className="rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200">{status}</div> : null}
    </div>
  );
}
