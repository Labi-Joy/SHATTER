"use client";

import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { GlassPane, type PaneState } from "./GlassPane";
import { play, stop, stopAll, unlockAudio, readMutePref, setMutePref } from "@/lib/audio";

type SceneModeKind = "idle" | "ready" | "deciding" | "safe" | "shatter" | "crossed";

type Props = {
  row: number;
  mode: SceneModeKind;
  lastSide: 0 | 1 | null;
  canJump: boolean;
  onPickSide: (side: 0 | 1) => void;
};

export function BridgeScene({ row, mode, lastSide, canJump, onPickSide }: Props) {
  const reduced = !!useReducedMotion();
  const [selected, setSelected] = useState<0 | 1 | null>(null);
  const [muted, setMuted] = useState(false);
  const shardCount = useLowEndShardCount();
  const unlockRef = useRef(false);

  useEffect(() => {
    setMuted(readMutePref());
  }, []);

  // Audio reactions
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
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([30, 40, 80]);
    }
    if (mode === "safe") play("safe");
    if (mode === "crossed") {
      play("win");
      if (!reduced) confetti({ particleCount: 110, spread: 70, startVelocity: 35, origin: { y: 0.6 } });
    }
    if (mode === "ready" || mode === "deciding") play("creak");
    else stop("creak");
  }, [mode, reduced]);

  useEffect(() => () => stopAll(), []);

  // Unlock audio on first interaction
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

  // Reset selection when row changes
  useEffect(() => setSelected(null), [row]);

  function paneState(side: 0 | 1): PaneState {
    if (mode === "shatter" && lastSide === side) return "shatter";
    if (mode === "safe" && lastSide === side) return "safe";
    if (mode === "deciding" && lastSide === side) return "deciding";
    if (selected === side) return "selected";
    return "idle";
  }

  function pick(side: 0 | 1) {
    if (!canJump || mode !== "ready") return;
    setSelected(side);
    play("click");
  }

  function confirm() {
    if (selected === null || !canJump) return;
    onPickSide(selected);
  }

  return (
    <div
      className="relative mx-auto flex h-[min(78dvh,680px)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/5"
      style={{
        background:
          "radial-gradient(60% 70% at 50% 20%, rgba(127,211,232,0.10), transparent 70%), linear-gradient(180deg, #04060e 0%, #080c1a 100%)",
      }}
    >
      <SceneHUD
        row={row}
        mode={mode}
        muted={muted}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          setMutePref(next);
        }}
      />

      <AmbientStars reduced={reduced} />

      <DepthHint row={row} />

      {/* Current-row stage: two large, obviously tappable panes */}
      <div className="relative z-10 mt-6 flex flex-1 flex-col items-center justify-center px-5">
        <div className="mb-3 text-center text-[11px] uppercase tracking-widest text-[#8ea3c2]">
          This is row {row + 1}. Tap the pane you trust.
        </div>
        <div className="flex items-center justify-center gap-4">
          <GlassPane
            side="left"
            state={paneState(0)}
            onTap={() => pick(0)}
            disabled={!canJump || mode !== "ready"}
            reducedMotion={reduced}
            shardCount={shardCount}
          />
          <GlassPane
            side="right"
            state={paneState(1)}
            onTap={() => pick(1)}
            disabled={!canJump || mode !== "ready"}
            reducedMotion={reduced}
            shardCount={shardCount}
          />
        </div>

        <ModeCaption mode={mode} />
      </div>

      <RedVignette active={mode === "shatter"} reduced={reduced} />

      <SceneBottom
        selected={selected}
        canJump={canJump && mode === "ready"}
        onConfirm={confirm}
        onClear={() => setSelected(null)}
      />

      <GlobalStyles />
    </div>
  );
}

function SceneHUD({
  row,
  mode,
  muted,
  onToggleMute,
}: {
  row: number;
  mode: SceneModeKind;
  muted: boolean;
  onToggleMute: () => void;
}) {
  const roleLabel = mode === "crossed" ? "You crossed" : mode === "shatter" ? "You fell" : "You are jumping";
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between p-3 text-[11px]">
      <span className="pointer-events-auto rounded-full border border-white/15 bg-black/50 px-3 py-1 backdrop-blur">
        Row {Math.min(row + 1, 6)} / 6
      </span>
      <div className="pointer-events-auto flex items-center gap-2">
        <span className="rounded-full border border-white/15 bg-black/50 px-3 py-1 backdrop-blur">{roleLabel}</span>
        <button
          onClick={onToggleMute}
          aria-label={muted ? "Unmute" : "Mute"}
          className="h-7 min-w-[32px] rounded-full border border-white/15 bg-black/50 px-2 backdrop-blur"
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>
    </div>
  );
}

// Depth hint: five small pane-shadow bands receding upward so the bridge still
// reads as a 3D corridor without blocking the click targets.
function DepthHint({ row }: { row: number }) {
  const total = 6;
  const remaining = Math.max(0, total - row - 1);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[70px] z-0 flex justify-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-2">
        {Array.from({ length: remaining }).map((_, i) => {
          const scale = 0.78 - i * 0.06;
          const opacity = Math.max(0.08, 0.32 - i * 0.055);
          return (
            <div
              key={i}
              style={{ transform: `scale(${Math.max(0.3, scale)})`, opacity }}
              className="flex gap-3"
            >
              <span className="h-10 w-28 rounded-md border border-white/10 bg-[rgba(127,211,232,0.08)]" />
              <span className="h-10 w-28 rounded-md border border-white/10 bg-[rgba(127,211,232,0.08)]" />
            </div>
          );
        })}
        {row >= 6 - 1 ? (
          <div className="mt-2 text-center text-[10px] font-medium tracking-widest text-[#7ff0aa]">
            ▲ FINISH
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ModeCaption({ mode }: { mode: SceneModeKind }) {
  const text =
    mode === "deciding"
      ? "The glass is deciding…"
      : mode === "safe"
      ? "Safe. Moving forward."
      : mode === "shatter"
      ? "The pane shattered."
      : mode === "crossed"
      ? "You crossed the bridge."
      : mode === "ready"
      ? ""
      : "Waiting…";
  return (
    <AnimatePresence mode="wait">
      {text ? (
        <motion.div
          key={text}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="mt-5 text-center text-[13px] text-[#eaf1ff]"
        >
          {text}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function SceneBottom({
  selected,
  canJump,
  onConfirm,
  onClear,
}: {
  selected: 0 | 1 | null;
  canJump: boolean;
  onConfirm: () => void;
  onClear: () => void;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 p-3">
      <div className="pointer-events-auto rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-center text-[13px] text-[#eaf1ff] backdrop-blur">
        Who do you trust?
      </div>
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
          disabled={selected === null || !canJump}
          className="h-11 flex-[2] rounded-md bg-[#7fd3e8] text-sm font-medium text-[#04060e] disabled:opacity-40"
        >
          {selected === null ? "Tap a pane" : `Jump ${selected === 0 ? "LEFT" : "RIGHT"}`}
        </button>
      </div>
    </div>
  );
}

function AmbientStars({ reduced }: { reduced: boolean }) {
  if (reduced) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 22 }).map((_, i) => (
        <span
          key={i}
          className="absolute h-[2px] w-[2px] rounded-full bg-white/60"
          style={{
            left: `${(i * 97) % 100}%`,
            top: `${(i * 31) % 55}%`,
            opacity: 0.2 + (i % 5) * 0.08,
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
      animate={{ opacity: reduced ? 0.45 : 0.7 }}
      transition={{ duration: 0.4 }}
      className="pointer-events-none absolute inset-0 z-10"
      style={{ boxShadow: "inset 0 0 120px 20px rgba(255,77,94,0.6)" }}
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
