// Centralised audio controller. Howler is lazy-loaded so the first paint stays
// fast on mobile, and audio is only unlocked after the first user tap (SPEC §9).
// Each sound falls back to a silent no-op if its CC0 asset is missing from
// /public/audio -- the UI still plays through, no console spam.

"use client";

type Sfx =
  | "creak" // ambient loop
  | "heartbeat" // decide loop
  | "crack" // pre-fall tick
  | "shatter"
  | "wind"
  | "safe"
  | "win"
  | "click";

type HowlCtor = new (opts: unknown) => {
  play: () => number;
  stop: () => void;
  mute: (v: boolean) => void;
  volume: (v?: number) => number | void;
  loop: (v?: boolean) => boolean | void;
};

let Howl: HowlCtor | null = null;
const cache = new Map<Sfx, ReturnType<HowlCtor extends new (o: unknown) => infer R ? never : never> | null>();
const instances = new Map<Sfx, { play: () => number; stop: () => void; mute: (v: boolean) => void; volume: (v?: number) => number | void }>();
let unlocked = false;
let muted = false;

const ASSETS: Record<Sfx, string[]> = {
  creak: ["/audio/creak.mp3"],
  heartbeat: ["/audio/heartbeat.mp3"],
  crack: ["/audio/crack.mp3"],
  shatter: ["/audio/shatter.mp3"],
  wind: ["/audio/wind.mp3"],
  safe: ["/audio/safe.mp3"],
  win: ["/audio/win.mp3"],
  click: ["/audio/click.mp3"],
};

const LOOPS: Partial<Record<Sfx, boolean>> = { creak: true, heartbeat: true };

export function readMutePref(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("shatter:mute") === "1";
}

export function setMutePref(next: boolean) {
  if (typeof window === "undefined") return;
  muted = next;
  window.localStorage.setItem("shatter:mute", next ? "1" : "0");
  for (const inst of instances.values()) inst.mute(next);
}

async function loadHowler(): Promise<HowlCtor | null> {
  if (Howl) return Howl;
  try {
    const mod = await import("howler");
    Howl = (mod as unknown as { Howl: HowlCtor }).Howl;
    return Howl;
  } catch {
    return null;
  }
}

export async function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  muted = readMutePref();
  await loadHowler();
}

export function play(name: Sfx) {
  if (!unlocked) return;
  const existing = instances.get(name);
  if (existing) {
    existing.play();
    return;
  }
  if (!Howl) return;
  try {
    const inst = new Howl({
      src: ASSETS[name],
      loop: !!LOOPS[name],
      volume: 0.6,
      html5: true,
      preload: true,
    }) as unknown as { play: () => number; stop: () => void; mute: (v: boolean) => void; volume: (v?: number) => number | void };
    inst.mute(muted);
    instances.set(name, inst);
    cache.set(name, null); // silence unused
    inst.play();
  } catch {
    // ignore missing files
  }
}

export function stop(name: Sfx) {
  const inst = instances.get(name);
  if (inst) inst.stop();
}

export function stopAll() {
  for (const inst of instances.values()) inst.stop();
}
