import { shatterAbi } from "./shatter-abi";
import { env, requireShatterAddress } from "./env";

export const SHATTER_ABI = shatterAbi;

export function shatterContract() {
  return { address: requireShatterAddress(), abi: shatterAbi } as const;
}

export function hasShatterAddress() {
  return !!env().shatterAddress;
}

// Advice encoding: contract returns 255 when unset, otherwise 0/1/2 meaning left/right/not-sure.
export type Advice = "left" | "right" | "unsure" | "none";
export function decodeAdvice(v: number): Advice {
  if (v === 0) return "left";
  if (v === 1) return "right";
  if (v === 2) return "unsure";
  return "none";
}

export const STATE_NAMES = [
  "Lobby",
  "InProgress",
  "AwaitingJumpResult",
  "AwaitingAccusation",
  "AwaitingReveal",
  "Finished",
  "Aborted",
] as const;
export type StateName = (typeof STATE_NAMES)[number];
