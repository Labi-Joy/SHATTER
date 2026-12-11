import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { click } from '../fx/audio'

/** primary: the red call to action from the reference (PLAY, GOT IT). secondary: cyan-edged. accent: solid cyan. */
type Kind = 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost'
type Size = 'md' | 'lg' | 'xl'

const KIND: Record<Kind, string> = {
  primary: 'hud hud-red [--fill:#3b0a12] text-white hover:[--fill:#4d0d18]',
  secondary: 'hud [--fill:#0c1a20] text-frost hover:[--fill:#10252d]',
  accent: 'cut bg-glass text-glass-ink hover:bg-[#7aecf5]',
  danger: 'cut bg-blood text-white hover:bg-[#ff5a6a]',
  ghost: 'cut text-frost-dim hover:text-frost hover:bg-white/[0.05]',
}
const SIZE: Record<Size, string> = {
  md: 'h-11 px-4 text-base [--c:8px]',
  lg: 'h-14 px-6 text-lg [--c:12px]',
  xl: 'title h-[4.25rem] px-8 text-[2.2rem] [--c:16px]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: Kind
  size?: Size
  icon?: ReactNode
  /** Neon halo; reserved for the one main action on a screen. */
  glow?: boolean
}

export function Button({ kind = 'secondary', size = 'md', icon, glow, className = '', children, onClick, ...rest }: ButtonProps) {
  const button = (
    <button
      {...rest}
      onClick={(e) => {
        click()
        onClick?.(e)
      }}
      className={`inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition-[background-color,transform] duration-100 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${KIND[kind]} ${SIZE[size]} ${glow ? 'w-full' : ''} ${className}`}
    >
      {icon}
      {children}
    </button>
  )
  if (!glow) return button
  return <span className={`flex ${kind === 'primary' ? 'glow-red' : 'glow'}`}>{button}</span>
}
