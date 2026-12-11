import { create } from 'zustand'

export interface Settings {
  muted: boolean
  volume: number
  timers: boolean
  tips: boolean
  calm: boolean
  largeText: boolean
  quality: 'low' | 'high'
}

const KEY = 'shatter:settings:v1'
const isPhone = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches
const DEFAULTS: Settings = { muted: false, volume: 0.8, timers: true, tips: true, calm: false, largeText: false, quality: isPhone ? 'low' : 'high' }

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

export const useSettings = create<Settings>()(() => load())

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  useSettings.setState({ [key]: value } as Partial<Settings>)
  try {
    localStorage.setItem(KEY, JSON.stringify(useSettings.getState()))
  } catch {
    // Settings stay for this session.
  }
}

export const calmMotion = () =>
  useSettings.getState().calm || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
