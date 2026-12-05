"use client";

import { useEffect, useState } from "react";
import { BridgeScene } from "./pov/BridgeScene";

type Props = {
  rows: { row: number; side: 0 | 1; safe: boolean }[];
};

// Replays the recorded jumps at 1.25x speed using the same BridgeScene.
// SPEC §8: no UI controls, this is the clip for the video.
export function PovReplay({ rows }: Props) {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"ready" | "deciding" | "safe" | "shatter" | "crossed">("ready");

  useEffect(() => {
    if (step >= rows.length) return;
    const r = rows[step];
    setMode("deciding");
    const t1 = setTimeout(() => setMode(r.safe ? "safe" : "shatter"), 960);
    const t2 = setTimeout(() => {
      if (!r.safe) return;
      if (step + 1 === rows.length) setMode("crossed");
      else {
        setStep((s) => s + 1);
        setMode("ready");
      }
    }, 1760);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [step, rows]);

  const current = rows[Math.min(step, rows.length - 1)];
  return (
    <BridgeScene
      row={current ? current.row : 0}
      mode={mode}
      lastSide={current?.side ?? null}
      canJump={false}
      onPickSide={() => {}}
    />
  );
}
