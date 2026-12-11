import { useSettings } from '../settings/store'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuf: AudioBuffer | null = null
let wind: { stop: () => void } | null = null
/** The match wants the wind; it starts whenever audio is (or becomes) live. */
let windWanted = false

/**
 * Browsers start audio muted until a gesture, and a touch only counts on release (pointerup,
 * touchend, click), not on pointerdown. Phones can also suspend audio later (a call, the app in
 * the background), so every tap tries again.
 */
export function unlockAudio() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    applyVolume()
    useSettings.subscribe(applyVolume)
    ctx.onstatechange = () => {
      if (ctx?.state === 'running' && windWanted) beginWind()
    }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined)
}

/** Listens for gestures for the life of the page; call once at startup. */
export function armAudio() {
  for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(type, unlockAudio, { capture: true, passive: true })
}

function applyVolume() {
  const s = useSettings.getState()
  if (master && ctx) master.gain.setTargetAtTime(s.muted ? 0 : s.volume * 0.7, ctx.currentTime, 0.05)
}

function ready() {
  return ctx && master && ctx.state === 'running' ? { ac: ctx, out: master } : null
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.2, delay = 0, slideTo?: number) {
  const r = ready()
  if (!r) return
  const t = r.ac.currentTime + delay
  const o = r.ac.createOscillator()
  const g = r.ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(r.out)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(dur: number, filter: BiquadFilterType, freq: number, gain = 0.3, delay = 0, q = 1) {
  const r = ready()
  if (!r || !noiseBuf) return
  const t = r.ac.currentTime + delay
  const src = r.ac.createBufferSource()
  src.buffer = noiseBuf
  const f = r.ac.createBiquadFilter()
  f.type = filter
  f.frequency.value = freq
  f.Q.value = q
  const g = r.ac.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(r.out)
  src.start(t, Math.random())
  src.stop(t + dur)
}

export const click = () => tone(1800, 0.04, 'triangle', 0.06)
export const tick = () => tone(1100, 0.05, 'square', 0.03)
export const shout = () => tone(420, 0.12, 'sawtooth', 0.04, 0, 520)
export const jump = () => noise(0.35, 'bandpass', 900, 0.12, 0, 0.7)

/** Tempered glass taking a landing. */
export function land() {
  tone(2400, 0.25, 'sine', 0.08)
  tone(3600, 0.18, 'sine', 0.05, 0.01)
  noise(0.08, 'highpass', 3000, 0.06)
}

/** Weak pane giving way: a crack, a burst, then falling tinkles. */
export function shatter() {
  noise(0.05, 'highpass', 2500, 0.5)
  noise(0.7, 'bandpass', 4200, 0.35, 0.02, 0.8)
  noise(0.9, 'highpass', 6000, 0.2, 0.05)
  for (let i = 0; i < 14; i++) tone(2500 + Math.random() * 4500, 0.15 + Math.random() * 0.2, 'sine', 0.05, 0.05 + Math.random() * 0.8)
}

/** Glass under strain: a few faint ticks and a low groan. */
export function creak() {
  for (let i = 0; i < 3; i++) tone(3000 + Math.random() * 2500, 0.05, 'sine', 0.025, i * 0.07 + Math.random() * 0.05)
  tone(140 + Math.random() * 40, 0.5, 'triangle', 0.03, 0, 110)
}

export const buy = () => [880, 1320, 1760].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, i * 0.06))

export const fall = () => tone(520, 1.4, 'sine', 0.08, 0.1, 90)
export const win = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.6, 'triangle', 0.08, i * 0.09))
export const lose = () => [392, 330, 262].forEach((f, i) => tone(f, 0.7, 'sawtooth', 0.04, i * 0.18))
export const reveal = () => {
  tone(110, 1.2, 'sawtooth', 0.06)
  tone(165, 1.2, 'sawtooth', 0.04, 0.05)
}

/** Low wind under the bridge while a match is on. */
export function startWind() {
  windWanted = true
  beginWind()
}

function beginWind() {
  const r = ready()
  if (!r || !noiseBuf || wind) return
  const src = r.ac.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const f = r.ac.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 380
  const g = r.ac.createGain()
  g.gain.value = 0
  g.gain.linearRampToValueAtTime(0.09, r.ac.currentTime + 2)
  const lfo = r.ac.createOscillator()
  const lfoGain = r.ac.createGain()
  lfo.frequency.value = 0.13
  lfoGain.gain.value = 160
  lfo.connect(lfoGain).connect(f.frequency)
  src.connect(f).connect(g).connect(r.out)
  src.start()
  lfo.start()
  wind = {
    stop: () => {
      g.gain.linearRampToValueAtTime(0, r.ac.currentTime + 0.8)
      src.stop(r.ac.currentTime + 0.9)
      lfo.stop(r.ac.currentTime + 0.9)
      wind = null
    },
  }
}

export function stopWind() {
  windWanted = false
  wind?.stop()
}

export function buzz(ms: number | number[]) {
  if (useSettings.getState().calm) return
  try {
    navigator.vibrate?.(ms)
  } catch {
    // Not supported.
  }
}
