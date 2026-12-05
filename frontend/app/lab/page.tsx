"use client";

import { BridgeScene3D } from "@/components/scene/BridgeScene3D";
import { useEffect, useState } from "react";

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

export default function LabPage() {
  const [fps, setFps] = useState<number>(0);
  const [quality, setQuality] = useState<"high" | "medium" | "low">("medium");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setQuality(detectQuality());
    setMounted(true);
  }, []);

  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = () => {
      frames++;
      const now = performance.now();
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="relative overflow-hidden bg-[#040812] text-white"
      style={{ height: "100dvh", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {/* 3D scene */}
      <div className="absolute inset-0">
        {mounted ? <BridgeScene3D quality={quality} /> : null}
      </div>

      {/* Title + subtitle overlay */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center px-4 pt-[max(16px,env(safe-area-inset-top))] text-center">
        <h1
          className="font-black text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.7)]"
          style={{
            fontFamily: '"Impact", "Oswald", "Arial Narrow", sans-serif',
            letterSpacing: "0.04em",
            fontSize: "clamp(2.25rem, 8vw, 5.5rem)",
            lineHeight: 1,
          }}
        >
          SHATTER
        </h1>
        <p
          className="mt-2 text-[#d7e2f0] drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
          style={{ fontSize: "clamp(0.78rem, 2.6vw, 1.1rem)" }}
        >
          Someone is lying. Choose carefully.
        </p>
      </div>

      {/* Sneakers overlay at bottom edge (CSS, not inside the canvas) */}
      <Sneakers />

      {/* Brand mark bottom-left */}
      <div
        className="pointer-events-none absolute left-3 z-20 uppercase tracking-widest text-[#8ea3c2]/90"
        style={{
          bottom: "max(12px, env(safe-area-inset-bottom))",
          fontSize: "clamp(9px, 2vw, 11px)",
        }}
      >
        Built on the Zama Protocol
      </div>

      {/* Dev readout — tiny on mobile */}
      <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-2 rounded-md border border-white/15 bg-black/60 px-2 py-1 text-[10px] text-[#cfe0f5] backdrop-blur sm:text-[11px]">
        <span>{fps} fps</span>
        <span className="opacity-40">|</span>
        <label className="flex items-center gap-1">
          q:
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value as "high" | "medium" | "low")}
            className="h-5 rounded bg-black/60 px-1 text-[10px]"
          >
            <option value="high">high</option>
            <option value="medium">medium</option>
            <option value="low">low</option>
          </select>
        </label>
      </div>
    </div>
  );
}

function Sneakers() {
  // Procedural sneakers: two angled, rounded dark forms at the bottom edge of
  // the viewport, implying first-person POV. Scales with viewport width so
  // the shoes never crowd the bridge on mobile.
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center">
      <svg
        viewBox="0 0 800 220"
        style={{
          height: "clamp(80px, 22dvh, 220px)",
          width: "min(100%, 680px)",
        }}
        preserveAspectRatio="xMidYEnd meet"
        className="opacity-95"
      >
        <defs>
          <linearGradient id="shoe" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1e2630" />
            <stop offset="0.55" stopColor="#0d1218" />
            <stop offset="1" stopColor="#05070b" />
          </linearGradient>
          <filter id="sfs" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
        </defs>
        {/* Left shoe */}
        <g transform="translate(120,30) rotate(-8)" filter="url(#sfs)">
          <ellipse cx="150" cy="130" rx="160" ry="62" fill="url(#shoe)" />
          <ellipse cx="160" cy="108" rx="138" ry="32" fill="#131a24" opacity="0.88" />
          <rect x="34" y="142" width="232" height="16" rx="7" fill="#d2d7dd" opacity="0.85" />
          {/* Laces */}
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={120 + i * 22} y={95} width={30} height={5} rx={2} fill="#1a2230" opacity="0.9" />
          ))}
        </g>
        {/* Right shoe */}
        <g transform="translate(360,30) rotate(10)" filter="url(#sfs)">
          <ellipse cx="150" cy="130" rx="160" ry="62" fill="url(#shoe)" />
          <ellipse cx="160" cy="108" rx="138" ry="32" fill="#131a24" opacity="0.88" />
          <rect x="34" y="142" width="232" height="16" rx="7" fill="#d2d7dd" opacity="0.85" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={120 + i * 22} y={95} width={30} height={5} rx={2} fill="#1a2230" opacity="0.9" />
          ))}
        </g>
      </svg>
    </div>
  );
}
