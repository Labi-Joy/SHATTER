import { useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { useGame } from '../game/store'
import { useSettings } from '../settings/store'
import { Bridge } from './Bridge'
import { Director } from './Director'
import { Robot } from './Robot'
import { SEAT_COLORS } from '../game/data'

function Crew() {
  const players = useGame((s) => s.players)
  const list = players.length ? players : SEAT_COLORS.map((color, seat) => ({ seat, color }))
  return (
    <>
      {list.map((p) => (
        <Robot key={`${p.seat}-${p.color}`} seat={p.seat} color={p.color} />
      ))}
    </>
  )
}

export default function Scene() {
  const quality = useSettings((s) => s.quality)
  return (
    <Canvas
      className="!fixed !inset-x-0 !top-0 !h-dvh"
      dpr={quality === 'low' ? [1, 1.5] : [1, 2]}
      camera={{ fov: 50, near: 0.1, far: 80, position: [3, 3, 6] }}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      onCreated={({ gl, scene, camera }) => {
        if (import.meta.env.DEV) Object.assign(window, { __three: { gl, scene, camera } })
      }}
    >
      <color attach="background" args={['#05070a']} />
      <fog attach="fog" args={['#05070a', 7, 30]} />
      <hemisphereLight args={['#bfe9ff', '#0a0306', 0.7]} />
      <directionalLight position={[4, 10, 6]} intensity={1.6} color="#dff6ff" />
      <pointLight position={[0, -6, -10]} intensity={30} distance={30} color="#ff3b4e" />
      <Suspense fallback={null}>
        <Bridge />
        <Crew />
      </Suspense>
      <Director />
    </Canvas>
  )
}

export { useProgress }
