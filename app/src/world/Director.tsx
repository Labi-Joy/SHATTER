import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { calmMotion } from '../settings/store'
import { endZ, stepZ } from './layout'

interface Shot {
  pos: [number, number, number]
  look: [number, number, number]
}

/** One camera shot per phase; the camera eases between them. */
function shotFor(phase: string, step: number, portrait: boolean): Shot {
  const back = portrait ? 1.45 : 1
  const z = step <= 0 ? 0.4 : stepZ(step - 1)
  switch (phase) {
    case 'idle':
      return { pos: [1.6, 3 * back, 5.2 * back], look: [0, -0.3, -6] }
    case 'reveal':
      return { pos: [0, 8 * back, 6 * back], look: [0, 0, -6] }
    case 'resolve':
      return { pos: [0, 2.6 * back, z + 3.6 * back], look: [0, -0.4, stepZ(step) - 2] }
    case 'ended':
      return { pos: [0, 2.8 * back, endZ() + 5 * back], look: [0, 0.3, endZ() - 0.5] }
    default:
      return { pos: [0, 3.2 * back, z + 4.6 * back], look: [0, 0, stepZ(step) - 2.5] }
  }
}

/** In portrait the bottom sheet covers the lower half; shift the picture up to keep the action clear. */
function liftFor(phase: string) {
  if (phase === 'ended') return 0.3
  if (phase === 'idle') return 0
  return 0.2
}

export function Director() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const lift = useRef(0)
  const look = useRef(new THREE.Vector3(0, 0, -8))
  const target = new THREE.Vector3()
  const lookTarget = new THREE.Vector3()

  useFrame((_, dt) => {
    const { phase, step } = useGame.getState()
    const shot = shotFor(phase, step, size.width < size.height)
    target.set(...shot.pos)
    lookTarget.set(...shot.look)
    const k = calmMotion() ? 1 : 1 - Math.exp(-dt * (phase === 'resolve' ? 3.2 : 1.8))
    camera.position.lerp(target, k)
    look.current.lerp(lookTarget, k)
    if (phase === 'idle' && !calmMotion()) {
      const t = performance.now() / 1000
      camera.position.x = 1.6 * Math.cos(t * 0.08)
    }
    camera.lookAt(look.current)
    const want = size.width < size.height ? liftFor(phase) : 0
    const next = lift.current + (want - lift.current) * k
    if (Math.abs(next - lift.current) > 1e-4 || (want === 0 && lift.current !== 0)) {
      lift.current = Math.abs(next - want) < 1e-3 ? want : next
      if (lift.current === 0) camera.clearViewOffset()
      else camera.setViewOffset(size.width, size.height, 0, size.height * lift.current, size.width, size.height)
    }
  })
  return null
}
