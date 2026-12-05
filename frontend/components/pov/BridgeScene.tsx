"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { GlassPane, type PaneState } from "./GlassPane";
import { play, stop, stopAll, unlockAudio, readMutePref, setMutePref } from "@/lib/audio";

type SceneMode =
  | { kind: "ready"; row: number } // waiting for jumper to pick a side
  | { kind: "deciding"; row: number; side: 0 | 1 } // jump submitted, awaiting result
  | { kind: "safe"; row: number; side: 0 | 1 } // result safe, about to advance
  | { kind: "shatter"; row: number; side: 0 | 1 } // fell on this row
  | { kind: "crossed" } // all 6 rows safe
  | { kind: "idle" }; // not jumping yet

type Props = {
  row: number;
  mode: SceneMode["kind"];
  lastSide: 0 | 1 | null;
  canJump: boolean;
  onPickSide: (side: 0 | 1) => void;
};

export function BridgeScene({ row, mode, lastSide, canJump, onPickSide }: Props) {
  const reduced = !!useReducedMotion();
  const [selected, setSelected] = useState<0 | 1 | null>(null);
  const [muted, setMuted] = useState(false);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const shardCount = useLowEndShardCount();

  useEffect(() => {
    setMuted(readMutePref());
  }, []);

  // Audio state machine
  useEffect(() => {
    if (!unlockRef.current) return;
    if (mode === "deciding") {
      play("heartbeat");
      play("crack");
    } else {
      stop("heartbeat");
    }
    if (mode === "shatter") {
      stop("heartbeat");
      play("shatter");
      play("wind");
      if (navigator.vibrate) navigator.vibrate([30, 40, 80]);
    }
    if (mode === "safe") {
      play("safe");
    }
    if (mode === "crossed") {
      play("win");
      if (!reduced) {
        confetti({ particleCount: 110, spread: 70, startVelocity: 35, origin: { y: 0.6 } });
      }
    }
    // keep ambient creak during gameplay
    if (mode === "ready" || mode === "deciding") play("creak");
    else if (mode === "crossed" || mode === "shatter") stop("creak");
    return () => {};
  }, [mode, reduced]);

  useEffect(() => () => stopAll(), []);

  // Unlock audio on first interaction
  const unlockRef = useRef(false);
  useEffect(() => {
    const unlock = async () => {
      await unlockAudio();
      unlockRef.current = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Clear selection when row changes
  useEffect(() => setSelected(null), [row]);

  function paneState(side: 0 | 1): PaneState {
    if (mode === "shatter" && lastSide === side) return "shatter";
    if (mode === "safe" && lastSide === side) return "safe";
    if (mode === "deciding" && lastSide === side) return "deciding";
    if (selected === side) return "selected";
    return "idle";
  }

  function pick(side: 0 | 1) {
    if (!canJump) return;
    setSelected(side);
    play("click");
  }

  function confirm() {
    if (selected === null || !canJump) return;
    onPickSide(selected);
  }

  const cameraVariants: Variants = useMemo(
    () => ({
      idle: { translateZ: 0, scale: 1, filter: "blur(0px)" },
      stepped: (r: number) => ({
        translateZ: r * 120,
        scale: 1,
        filter: "blur(0px)",
        transition: { type: "spring", stiffness: 90, damping: 14 },
      }),
      fall: {
        translateZ: 0,
        translateY: -200,
        scale: 1.25,
        filter: "blur(6px)",
        transition: { duration: 2, ease: "easeIn" },
      },
      win: {
        translateZ: (6 + 1) * 120,
        scale: 1.05,
        filter: "blur(0px)",
        transition: { duration: 1.2, ease: "easeOut" },
      },
    }),
    [],
  );

  const cameraKey: keyof typeof cameraVariants =
    mode === "shatter" ? "fall" : mode === "crossed" ? "win" : "stepped";

  return (
    <div className="relative mx-auto flex h-[min(74dvh,640px)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/5 bg-[#04060e]" style={{ perspective: "800px", perspectiveOrigin: "50% 35%" }}>
      <SceneHUD row={row} muted={muted} onToggleMute={() => {
        const next = !muted;
        setMuted(next);
        setMutePref(next);
      }} />

      {!reduced ? <AmbientStars /> : null}

      <motion.div
        ref={sceneRef}
        variants={cameraVariants}
        animate={cameraKey}
        custom={row}
        initial="idle"
        style={{
          transform: "rotateX(58deg)",
          transformStyle: "preserve-3d",
          willChange: "transform, filter",
        }}
        className="relative mx-auto mt-6 flex w-full flex-1 items-start justify-center"
      >
        <div className="relative" style={{ transformStyle: "preserve-3d" }}>
          <StartPlatform />
          {Array.from({ length: 6 }).map((_, r) => (
            <BridgeRow
              key={r}
              rowIndex={r}
              distance={r - row}
              leftState={r === row ? paneState(0) : r < row ? "safe" : "idle"}
              rightState={r === row ? paneState(1) : r < row ? "safe" : "idle"}
              onPickLeft={() => r === row && pick(0)}
              onPickRight={() => r === row && pick(1)}
              canTap={r === row && canJump && mode === "ready"}
              reducedMotion={reduced}
              shardCount={shardCount}
            />
          ))}
          <FinishPlatform />
        </div>
      </motion.div>

      <RedVignette active={mode === "shatter"} reduced={reduced} />
      <GlobalStyles />

      <SceneBottom
        selected={selected}
        canJump={canJump && mode === "ready"}
        onConfirm={confirm}
        onClear={() => setSelected(null)}
        mode={mode}
      />
    </div>
  );
}

function BridgeRow({
  rowIndex,
  distance,
  leftState,
  rightState,
  onPickLeft,
  onPickRight,
  canTap,
  reducedMotion,
  shardCount,
}: {
  rowIndex: number;
  distance: number; // distance from current row (negative = behind camera)
  leftState: PaneState;
  rightState: PaneState;
  onPickLeft: () => void;
  onPickRight: () => void;
  canTap: boolean;
  reducedMotion: boolean;
  shardCount: number;
}) {
  // Rows farther away are more faded and blurred
  const far = Math.max(0, distance);
  const opacity = Math.max(0.35, 1 - far * 0.09);
  const blur = Math.min(2, far * 0.3);
  return (
    <div
      className="absolute left-1/2 top-0 flex -translate-x-1/2 items-center gap-2"
      style={{
        transform: `translateZ(${-rowIndex * 120}px)`,
        opacity,
        filter: `blur(${blur}px)`,
      }}
    >
      <GlassPane side="left" state={leftState} onTap={onPickLeft} disabled={!canTap} reducedMotion={reducedMotion} shardCount={shardCount} />
      <GlassPane side="right" state={rightState} onTap={onPickRight} disabled={!canTap} reducedMotion={reducedMotion} shardCount={shardCount} />
    </div>
  );
}

function StartPlatform() {
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2"
      style={{
        transform: "translateZ(120px) translateY(140px)",
        width: 300,
        height: 60,
        background: "linear-gradient(180deg, rgba(127,211,232,0.12), rgba(127,211,232,0))",
        borderTop: "1px solid rgba(191,243,255,0.5)",
      }}
    />
  );
}

function FinishPlatform() {
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 text-center"
      style={{
        transform: `translateZ(${-6 * 120 - 60}px)`,
        width: 300,
      }}
    >
      <div
        className="mx-auto h-[60px] rounded-md"
        style={{
          background:
            "linear-gradient(180deg, rgba(127,240,170,0.15), rgba(127,240,170,0))",
          boxShadow: "inset 0 1px 0 rgba(127,240,170,0.8)",
        }}
      />
      <div className="mt-1 text-[11px] font-medium tracking-widest text-[#7ff0aa]">FINISH</div>
    </div>
  );
}

function SceneHUD({ row, muted, onToggleMute }: { row: number; muted: boolean; onToggleMute: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-between p-3 text-[11px]">
      <span className="pointer-events-auto rounded-full border border-white/15 bg-black/40 px-3 py-1 backdrop-blur">
        Row {row + 1} / 6
      </span>
      <div className="pointer-events-auto flex gap-2">
        <span className="rounded-full border border-white/15 bg-black/40 px-3 py-1 backdrop-blur">You are jumping</span>
        <button
          onClick={onToggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          className="h-7 min-w-[28px] rounded-full border border-white/15 bg-black/40 px-2 backdrop-blur"
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>
    </div>
  );
}

function SceneBottom({
  selected,
  canJump,
  onConfirm,
  onClear,
  mode,
}: {
  selected: 0 | 1 | null;
  canJump: boolean;
  onConfirm: () => void;
  onClear: () => void;
  mode: SceneMode["kind"];
}) {
  const msg =
    mode === "deciding" ? "The glass is deciding…" : mode === "shatter" ? "The pane shattered." : mode === "crossed" ? "You crossed." : "Who do you trust?";
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 p-3">
      <div className="pointer-events-auto rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-center text-[13px] text-[#eaf1ff] backdrop-blur">
        {msg}
      </div>
      {canJump ? (
        <div className="pointer-events-auto flex gap-2">
          <button
            onClick={onClear}
            disabled={selected === null}
            className="h-11 flex-1 rounded-md border border-white/10 bg-white/5 text-sm disabled:opacity-40"
          >
            Clear
          </button>
          <button
            onClick={onConfirm}
            disabled={selected === null}
            className="h-11 flex-[2] rounded-md bg-[#7fd3e8] text-sm font-medium text-[#04060e] disabled:opacity-40"
          >
            {selected === null ? "Tap a pane" : `Jump ${selected === 0 ? "LEFT" : "RIGHT"}`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function AmbientStars() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 18 }).map((_, i) => (
        <span
          key={i}
          className="absolute h-[2px] w-[2px] rounded-full bg-white/60"
          style={{
            left: `${(i * 97) % 100}%`,
            top: `${(i * 31) % 50}%`,
            opacity: 0.25 + (i % 5) * 0.08,
          }}
        />
      ))}
    </div>
  );
}

function RedVignette({ active, reduced }: { active: boolean; reduced: boolean }) {
  if (!active) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: reduced ? 0.4 : 0.7 }}
      transition={{ duration: 0.4 }}
      className="pointer-events-none absolute inset-0"
      style={{
        boxShadow: "inset 0 0 120px 20px rgba(255,77,94,0.6)",
      }}
    />
  );
}

function GlobalStyles() {
  return (
    <style>{`
      @keyframes paneSweep { 0% { background-position: 150% 0; } 100% { background-position: -50% 0; } }
      @keyframes paneCrack { 0%, 100% { opacity: 0; } 20%, 60% { opacity: 1; } }
    `}</style>
  );
}

function useLowEndShardCount() {
  const [n, setN] = useState(8);
  useEffect(() => {
    const cores = (navigator as unknown as { hardwareConcurrency?: number }).hardwareConcurrency ?? 8;
    setN(cores <= 4 ? 5 : 8);
  }, []);
  return n;
}
