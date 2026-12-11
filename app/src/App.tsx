import { lazy, Suspense, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { useSettings } from './settings/store'
import { Boot } from './shell/Boot'
import { PageMeta } from './shell/PageMeta'
import { Match } from './routes/Match'
import { Title } from './routes/Title'

const Scene = lazy(() => import('./world/Scene'))
const How = lazy(() => import('./routes/How'))
const Profile = lazy(() => import('./routes/Profile'))
const Ranks = lazy(() => import('./routes/Ranks'))
const Shop = lazy(() => import('./routes/Shop'))
const Room = lazy(() => import('./routes/Room'))

export default function App() {
  const [booted, setBooted] = useState(false)
  const largeText = useSettings((s) => s.largeText)
  useEffect(() => {
    document.documentElement.dataset.text = largeText ? 'large' : ''
  }, [largeText])

  return (
    <>
      <PageMeta />
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      {!booted && <Boot onDone={() => setBooted(true)} />}
      {booted && (
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Title />} />
            <Route path="/match" element={<Match />} />
            <Route path="/how" element={<How />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/ranks" element={<Ranks />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/room" element={<Room />} />
            <Route path="/room/:id" element={<Room />} />
          </Routes>
        </Suspense>
      )}
    </>
  )
}
