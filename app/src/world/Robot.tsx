import { Html, useGLTF } from '@react-three/drei'
import { Volume2 } from 'lucide-react'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { fall as fallSound, jump as jumpSound, land } from '../fx/audio'
import { useGame } from '../game/store'
import type { Side } from '../game/types'
import { SideName } from '../game/words'
import { LAND_DELAY, breakAt, takeoff } from '../game/landing'
import { parseSpot, standAt, spotKey, spotOf } from './layout'

export const ROBOT_URL = '/m/robot.glb'
const SCALE = 0.15
const JUMP_TIME = LAND_DELAY

type Clip = 'Idle' | 'Jump' | 'Death' | 'Wave' | 'Yes' | 'No' | 'ThumbsUp' | 'Dance' | 'Running' | 'Walking'

export function Robot({ seat, color }: { seat: number; color: string }) {
  const { scene, animations } = useGLTF(ROBOT_URL)
  const model = useMemo(() => {
    const m = clone(scene)
    m.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.frustumCulled = false
      const src = mesh.material as THREE.MeshStandardMaterial
      if (src.name === 'Main') {
        const mat = src.clone()
        mat.color.set(color)
        mesh.material = mat
      } else if (src.name === 'Grey') {
        const mat = src.clone()
        mat.color.set('#2a333d')
        mesh.material = mat
      }
    })
    return m
  }, [scene, color])

  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  const actions = useMemo(() => {
    const out = {} as Record<Clip, THREE.AnimationAction>
    for (const clip of animations) out[clip.name as Clip] = mixer.clipAction(clip)
    for (const once of ['Jump', 'Death', 'Wave', 'Yes', 'No', 'ThumbsUp'] as Clip[]) {
      out[once].setLoop(THREE.LoopOnce, 1)
      out[once].clampWhenFinished = true
    }
    return out
  }, [animations, mixer])

  const current = useRef<THREE.AnimationAction | null>(null)
  const play = (name: Clip, fade = 0.2) => {
    const next = actions[name]
    if (current.current === next) return
    next.reset().fadeIn(fade).play()
    current.current?.fadeOut(fade)
    current.current = next
  }

  const finished = useGame((s) => s.phase === 'ended')
  // You land the moment you tap; everyone else lands when the step resolves.
  const key = useGame((s) =>
    seat === s.you && s.phase === 'jump' && s.myJump !== null
      ? spotKey({ step: s.step, side: s.myJump, fell: false })
      : spotKey(spotOf(s.log, seat, s.phase === 'ended')),
  )
  const won = useGame((s) => s.phase === 'ended' && !!s.outcome?.survivors.includes(seat))
  const call = useGame((s) => {
    if (s.phase !== 'shout' && s.phase !== 'jump' && s.phase !== 'call') return undefined
    const e = s.log.findLast((e) => e.kind === 'call' && e.step === s.step && e.seat === seat)
    return e && e.kind === 'call' ? e.side : undefined
  })
  const name = useGame((s) => (s.players[seat] ? (seat === s.you ? 'You' : s.players[seat].name) : ''))
  const you = useGame((s) => s.you)

  const group = useRef<THREE.Group>(null)
  const motion = useRef({
    from: new THREE.Vector3(...standAt({ step: -1, side: null, fell: false }, seat)),
    to: new THREE.Vector3(...standAt({ step: -1, side: null, fell: false }, seat)),
    t: 1,
    kind: 'idle' as 'idle' | 'jump' | 'walk' | 'fall',
    fallT: 0,
    gone: false,
  })

  useEffect(() => {
    play('Idle', 0)
    return () => {
      mixer.stopAllAction()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixer])

  useEffect(() => {
    const spot = parseSpot(key)
    const m = motion.current
    const { result, you, phase } = useGame.getState()
    const fresh = phase === 'resolve' && result && result.step === spot.step ? result : null
    if ((group.current?.position ?? m.to).distanceTo(new THREE.Vector3(...standAt(spot, seat))) < 0.01) {
      // Already standing on the pane that just failed: it breaks when the first player lands on it.
      if (!spot.fell || m.kind === 'fall') return
      const t = setTimeout(
        () => {
          m.kind = 'fall'
          m.fallT = 0.0001
          play('Death', 0.1)
          fallSound()
        },
        (fresh ? breakAt(fresh, you) : LAND_DELAY) * 1000,
      )
      return () => clearTimeout(t)
    }
    // When a step resolves, the others jump one at a time.
    const go = () => {
      m.from.copy(group.current?.position ?? m.to)
      m.to.set(...standAt(spot, seat))
      m.t = 0
      m.kind = finished ? 'walk' : 'jump'
      m.fallT = spot.fell ? 0.0001 : 0
      if (m.kind === 'jump') {
        play('Jump', 0.1)
        jumpSound()
      } else play('Running')
    }
    const wait = fresh && seat !== you ? takeoff(fresh, seat, you) : 0
    if (!wait) return go()
    const t = setTimeout(go, wait * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    if (call === null || call === undefined) return
    play('Yes', 0.15)
    const t = setTimeout(() => play('Idle'), 1300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call])

  useEffect(() => {
    if (won) play('Dance', 0.4)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won])

  useFrame((_, dt) => {
    mixer.update(dt)
    const g = group.current
    const m = motion.current
    if (!g) return
    if (m.kind === 'jump' || m.kind === 'walk') {
      const dur = m.kind === 'jump' ? JUMP_TIME : 1.6
      m.t = Math.min(1, m.t + dt / dur)
      g.position.lerpVectors(m.from, m.to, m.kind === 'jump' ? m.t : 1 - (1 - m.t) ** 2)
      if (m.kind === 'jump') g.position.y += Math.sin(m.t * Math.PI) * 0.7
      const dir = new THREE.Vector3().subVectors(m.to, m.from)
      g.rotation.y = Math.atan2(dir.x, dir.z) || Math.PI
      if (m.t >= 1) {
        m.kind = m.fallT > 0 ? 'fall' : 'idle'
        if (m.kind === 'fall') {
          play('Death', 0.1)
          fallSound()
        } else {
          if (m.from.distanceTo(m.to) > 0.01 && !finished) land()
          play(won ? 'Dance' : 'Idle')
          g.rotation.y = Math.PI
        }
      }
    } else if (m.kind === 'fall' && !m.gone) {
      m.fallT += dt
      g.position.y -= 9 * m.fallT * dt * 2
      g.rotation.x += dt * 1.5
      if (g.position.y < -30) {
        m.gone = true
        g.visible = false
      }
    }
  })

  const fell = parseSpot(key).fell
  return (
    <group ref={group} position={motion.current.to.toArray()} rotation-y={Math.PI}>
      <primitive object={model} scale={SCALE} />
      {seat === you && !fell && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
          <ringGeometry args={[0.26, 0.31, 32]} />
          <meshBasicMaterial color="#4fe3f0" toneMapped={false} />
        </mesh>
      )}
      {call !== undefined && call !== null && !fell && <Bubble color={color} name={name} side={call} />}
    </group>
  )
}

function Bubble({ name, side, color }: { name: string; side: Side; color: string }) {
  return (
    <Html position={[0, 1.15, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div className="flex flex-col items-center">
        <div className="hud hud-sm flex items-center gap-2 px-3 py-1.5 whitespace-nowrap [--fill:#08161b]" style={{ ['--edge' as string]: color }}>
          <Volume2 className="size-4 text-glass" />
          <span className="flex flex-col">
            <span className="text-xs leading-none font-semibold text-frost-dim">{name}</span>
            <span className="title text-lg leading-tight text-frost">{`${SideName(side)}!`}</span>
          </span>
        </div>
        <svg width="14" height="8" viewBox="0 0 14 8" className="-mt-px" aria-hidden>
          <path d="M0 0h14L7 8z" fill={color} />
        </svg>
      </div>
    </Html>
  )
}

useGLTF.preload(ROBOT_URL)
