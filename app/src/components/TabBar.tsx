import { NavLink } from 'react-router'
import { click } from '../fx/audio'
import { LobbyIcon, ProfileIcon, RanksIcon, ShopIcon } from './icons'

const TABS = [
  { to: '/', label: 'Lobby', icon: LobbyIcon },
  { to: '/shop', label: 'Shop', icon: ShopIcon },
  { to: '/ranks', label: 'Ranks', icon: RanksIcon },
  { to: '/profile', label: 'Profile', icon: ProfileIcon },
]

/** The four places from the reference nav bar. The active tab is lit cyan; the rest sit in red frames. */
export function TabBar() {
  return (
    <nav className="mx-auto grid w-full max-w-md grid-cols-4 gap-1.5" aria-label="Main">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          replace
          onClick={click}
          className={({ isActive }) =>
            `hud hud-sm title flex h-16 flex-col items-center justify-center gap-1 text-[0.95rem] transition-colors ${
              isActive ? 'glow [--fill:#0b3a41] text-glass' : 'hud-red [--edge:rgb(255_59_78/0.55)] [--fill:#160a0e] text-frost-dim hover:text-frost'
            }`
          }
        >
          <Icon className="size-6" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
