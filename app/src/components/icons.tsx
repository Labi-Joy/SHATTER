import type { SVGProps } from 'react'

/** The game's own icon set, drawn from the reference sheet: line icons on a 24 grid. */
type P = SVGProps<SVGSVGElement>
const base = (p: P) => ({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const, ...p })

/** A stepped tower with a broken top: the lobby. */
export const LobbyIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 20h18M5 20l1.5-4h11l1.5 4M7 16l1.5-4h7l1.5 4M9 12l1.2-4h3.6L15 12" />
    <path d="M10.6 8 11.4 4.5l1 1.5.9-1.8.3 3.8M10 20v-2.5a2 2 0 0 1 4 0V20" />
  </svg>
)

/** A banded crate: the shop. */
export const ShopIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="6" width="14" height="12" rx="1" />
    <path d="M3 9v6M21 9v6M5 9h14M5 15h14M9 6v12M15 6v12" />
  </svg>
)

/** A podium with a star: ranks. */
export const RanksIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 20v-5h5v5M8 20v-9h8v9M16 20v-6h5v6M2 20h20" />
    <path d="m12 2.8.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2L9.1 5l2-.3z" />
  </svg>
)

/** The crew helmet: profile. */
export const ProfileIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 13V9.5a6 6 0 0 1 12 0V13l-1.5 2h-9z" />
    <path d="M8 10.5h8l-1 2h-6zM4 21c.6-2.6 2.3-4 4.5-4.6L12 19l3.5-2.6c2.2.6 3.9 2 4.5 4.6" />
  </svg>
)

export const MicIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6M12 7h2.5M12 10h2.5" />
  </svg>
)

/** Ping arrows sit in targeting brackets, like the reference. */
export const PingLeftIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" />
    <path d="M15 7 8 12l7 5-2-5z" />
  </svg>
)
export const PingRightIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4" />
    <path d="m9 7 7 5-7 5 2-5z" />
  </svg>
)

/** Radar sweep over a pane: the calls board ("scanner"). */
export const ScannerIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 12 19 5M12 3a9 9 0 1 0 9 9" />
    <path d="M12 7a5 5 0 1 0 5 5" />
    <circle cx="12" cy="12" r="1" />
  </svg>
)

export const CoinIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M14.8 9.2a3.4 3.4 0 1 0 0 5.6" />
  </svg>
)

export const CrownIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 17 3 7l5 4 4-6 4 6 5-4-1 10z" />
    <path d="M4 20h16" />
  </svg>
)

export const SkullIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 11a7 7 0 0 1 14 0c0 2.3-1 3.6-2 4.4V18H7v-2.6c-1-.8-2-2.1-2-4.4Z" />
    <circle cx="9.3" cy="11.5" r="1.6" />
    <circle cx="14.7" cy="11.5" r="1.6" />
    <path d="M10 21v-3M14 21v-3M12 14.5v1" />
  </svg>
)
