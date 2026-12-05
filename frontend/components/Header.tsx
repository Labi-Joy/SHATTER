"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";

export function Header() {
  return (
    <header className="sticky top-0 z-20 flex w-full items-center justify-between border-b border-white/5 bg-[#04060e]/70 px-4 py-3 backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#7fd3e8]" />
        <span className="text-sm tracking-widest text-[#8ea3c2]">SHATTER</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden sm:inline rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-[#bfd0ea]">
          state is encrypted
        </span>
        <ConnectButton
          accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
          chainStatus="icon"
          showBalance={false}
        />
      </div>
    </header>
  );
}
