import { useEffect } from 'react'
import { useLocation } from 'react-router'

const SITE = 'https://shatter-glass-bridge.netlify.app'
const HOME = {
  title: 'Shatter: the glass-bridge imposter game, on-chain',
  description:
    'Cross an 8-step glass bridge with three others. Each of you saw two safe panes, and one of you is lying. Free to play, encrypted on-chain with Zama FHE.',
}

/** Per-screen title and description. Screens that only make sense mid-session stay out of search. */
const PAGES: Record<string, { title: string; description: string; index: boolean }> = {
  '/': { ...HOME, index: true },
  '/how': {
    title: 'How to play · Shatter',
    description: 'The rules of Shatter: eight steps of glass, two safe panes each, and anyone can bluff. How calls, secret jumps and on-chain proofs keep it fair.',
    index: true,
  },
  '/ranks': {
    title: 'Leaderboard · Shatter',
    description: 'Top survivors on the Shatter glass bridge, read straight from settled on-chain matches.',
    index: true,
  },
  '/shop': { title: 'Skins · Shatter', description: 'Paint your robot. Looks only: nothing in the shop changes the odds.', index: false },
  '/profile': { title: 'Profile · Shatter', description: 'Your name, wallet and survival record.', index: false },
  '/match': { title: 'On the bridge · Shatter', description: HOME.description, index: false },
  '/room': { title: 'Rooms · Shatter', description: 'Open a room or join one that is waiting, and cross the glass together. Anyone can bluff their way across.', index: false },
}

function tag(selector: string, create: () => HTMLElement) {
  return (document.head.querySelector(selector) as HTMLElement | null) ?? document.head.appendChild(create())
}
function meta(name: string, content: string) {
  tag(`meta[name="${name}"]`, () => Object.assign(document.createElement('meta'), { name })).setAttribute('content', content)
}

/** Keeps the document head in step with the route. Social previews use the static tags in index.html. */
export function PageMeta() {
  const { pathname } = useLocation()
  useEffect(() => {
    const key = pathname.startsWith('/room') ? '/room' : pathname
    const page = PAGES[key] ?? { ...HOME, index: false }
    document.title = page.title
    meta('description', page.description)
    meta('robots', page.index ? 'index, follow, max-image-preview:large' : 'noindex, follow')
    tag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).setAttribute('href', SITE + (key === '/' ? '/' : key))
  }, [pathname])
  return null
}
