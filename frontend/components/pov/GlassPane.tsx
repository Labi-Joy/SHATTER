"use client";

import { motion, type Variants } from "framer-motion";
import { useMemo } from "react";

export type PaneState = "idle" | "selected" | "deciding" | "safe" | "shatter";

type Props = {
  side: "left" | "right";
  state: PaneState;
  onTap: () => void;
  disabled: boolean;
  reducedMotion: boolean;
  shardCount: number;
};

const idleVariants: Variants = {
  idle: {
    rotateX: 0,
    y: 0,
    boxShadow: "0 0 0 1px rgba(191,243,255,0.35), inset 0 0 40px rgba(127,211,232,0.12)",
  },
  selected: {
    y: -4,
    boxShadow: "0 0 0 2px #ffc857, 0 0 24px rgba(255,200,87,0.35), inset 0 0 40px rgba(255,200,87,0.08)",
  },
  deciding: {
    x: [0, -2, 2, -1, 1, 0],
    transition: { duration: 0.35, repeat: Infinity, ease: "easeInOut" },
  },
  safe: {
    boxShadow: "0 0 0 2px #7ff0aa, 0 0 32px rgba(127,240,170,0.5)",
  },
  shatter: { opacity: 0 },
};

export function GlassPane({ side, state, onTap, disabled, reducedMotion, shardCount }: Props) {
  const shards = useMemo(() => {
    const n = shardCount;
    return Array.from({ length: n }).map((_, i) => ({
      i,
      clip:
        i % 2 === 0
          ? "polygon(0% 0%, 50% 0%, 25% 100%)"
          : "polygon(50% 0%, 100% 0%, 75% 100%)",
      dx: (Math.random() - 0.5) * 60,
      rot: (Math.random() - 0.5) * 360,
      delay: i * 0.02,
    }));
  }, [shardCount]);

  return (
    <button
      type="button"
      onClick={onTap}
      disabled={disabled}
      aria-label={`${side} pane`}
      className="relative h-[170px] w-[150px] touch-manipulation rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#7fd3e8] disabled:cursor-not-allowed"
    >
      <motion.div
        variants={idleVariants}
        animate={reducedMotion ? (state === "shatter" ? "shatter" : "idle") : state}
        initial="idle"
        className="relative h-full w-full overflow-hidden rounded-md"
        style={{
          background:
            "linear-gradient(135deg, rgba(127,211,232,0.22) 0%, rgba(127,211,232,0.1) 60%, rgba(127,211,232,0.18) 100%)",
          backdropFilter: "blur(0.4px)",
        }}
      >
        {!reducedMotion ? (
          <span
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(115deg, transparent 20%, rgba(191,243,255,0.35) 50%, transparent 80%)",
              backgroundSize: "200% 100%",
              animation: "paneSweep 3s linear infinite",
              mixBlendMode: "screen",
            }}
          />
        ) : null}
        {state === "deciding" && !reducedMotion ? (
          <span
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(255,77,94,0.25), transparent)",
              animation: "paneCrack 1.2s ease-in-out infinite",
            }}
          />
        ) : null}
        {state === "safe" && !reducedMotion ? (
          <motion.span
            initial={{ opacity: 0.6, scale: 1 }}
            animate={{ opacity: 0, scale: 1.6 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="pointer-events-none absolute inset-0 rounded-md"
            style={{ boxShadow: "0 0 0 10px rgba(127,211,232,0.45)" }}
          />
        ) : null}
      </motion.div>

      {state === "shatter" ? (
        <div className="pointer-events-none absolute inset-0">
          {shards.map((s) => (
            <motion.span
              key={s.i}
              initial={{ y: 0, x: 0, opacity: 1, rotate: 0 }}
              animate={
                reducedMotion
                  ? { opacity: 0 }
                  : { y: 600, x: s.dx, opacity: 0, rotate: s.rot }
              }
              transition={{ duration: reducedMotion ? 0.35 : 0.9, delay: s.delay }}
              className="absolute inset-0"
              style={{
                clipPath: s.clip,
                background:
                  "linear-gradient(135deg, rgba(191,243,255,0.55), rgba(127,211,232,0.3))",
                boxShadow: "inset 0 0 8px rgba(255,255,255,0.4)",
              }}
            />
          ))}
        </div>
      ) : null}
    </button>
  );
}
