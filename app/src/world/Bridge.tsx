import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { shatter as shatterSound, buzz } from '../fx/audio'
import { breakAt } from '../game/landing'
import { stepsOfPair } from '../game/rules'
import { useGame } from '../game/store'
import { STEPS, type Side } from '../game/types'
import { PANE, SPACING, endZ, paneX, stepZ } from './layout'
import { shardGeometry, shardMaterial } from './shards'


const COLORS = {
  pane: new THREE.Color('#1d7f8c'),
  safe: new THREE.Color('#4fe3f0'),
  frame: new THREE.Color('#3fc6d4'),
  frameSafe: new THREE.Color('#9ff6ff'),
  mine: new THREE.Color('#3ddc84'),
  mineFill: new THREE.Color('#1f9e5c'),
  gone: new THREE.Color('#05070a'),
}

const paneIndex = (step: number, side: Side) => step * 2 + side

/** Rectangle outlines for all 16 panes, merged into one line mesh with vertex colours. */
function frameGeometry() {
  const pos: number[] = []
  const w = PANE.w / 2
  const d = PANE.d / 2
  const y = PANE.h / 2 + 0.002
  for (let step = 0; step < STEPS; step++)
    for (const side of [0, 1] as Side[]) {
      const x = paneX(side)
      const z = stepZ(step)
      const c = [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]]
      for (let i = 0; i < 4; i++) pos.push(c[i][0], y, c[i][1], c[(i + 1) % 4][0], y, c[(i + 1) % 4][1])
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3))
  return g
}

/** Rails, cross beams and the two platforms as one mesh. */
function structureGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const length = -endZ() + 3
  const midZ = endZ() / 2
  for (const x of [-1.78, 1.78]) {
    const rail = new THREE.BoxGeometry(0.1, 0.1, length)
    rail.translate(x, 0.55, midZ)
    parts.push(rail)
    const base = new THREE.BoxGeometry(0.14, 0.16, length)
    base.translate(x, -0.12, midZ)
    parts.push(base)
  }
  for (let step = 0; step <= STEPS; step++) {
    const beam = new THREE.BoxGeometry(3.6, 0.1, 0.12)
    beam.translate(0, -0.1, stepZ(step) + SPACING / 2)
    parts.push(beam)
    for (const x of [-1.78, 1.78]) {
      const post = new THREE.BoxGeometry(0.08, 0.7, 0.08)
      post.translate(x, 0.2, stepZ(step) + SPACING / 2)
      parts.push(post)
    }
  }
  const start = new THREE.BoxGeometry(3.8, 0.5, 2.2)
  start.translate(0, -0.25, 0.4)
  const end = new THREE.BoxGeometry(3.8, 0.5, 2.6)
  end.translate(0, -0.25, endZ() - 0.2)
  parts.push(start, end)
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))
}

function abyssTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(120,12,24,0.9)')
  grad.addColorStop(0.5, 'rgba(60,6,14,0.45)')
  grad.addColorStop(1, 'rgba(5,7,10,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function Shatter({ step, side, delay }: { step: number; side: Side; delay: number }) {
  const geo = useMemo(() => shardGeometry(step * 31 + side * 7 + 1), [step, side])
  const mat = useMemo(() => shardMaterial(), [])
  const ref = useRef<THREE.Mesh>(null)
  const t0 = useRef<number | null>(null)
  useEffect(() => () => {
    geo.dispose()
    mat.dispose()
  }, [geo, mat])
  useFrame(({ clock }) => {
    t0.current ??= clock.elapsedTime + delay
    const t = clock.elapsedTime - t0.current
    if (!ref.current) return
    ref.current.visible = t >= 0 && t < 2.3
    mat.uniforms.uT.value = Math.max(0, t)
  })
  return <mesh ref={ref} geometry={geo} material={mat} position={[paneX(side), PANE.h / 2, stepZ(step)]} visible={false} frustumCulled={false} />
}

/** Compiles the shard shader during boot, so the first shatter doesn't stall a frame. */
function WarmUp() {
  const geo = useMemo(() => shardGeometry(1), [])
  const mat = useMemo(() => shardMaterial(), [])
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const [done, setDone] = useState(false)
  useEffect(() => {
    gl.compile(scene, camera)
    const t = setTimeout(() => setDone(true), 500)
    return () => clearTimeout(t)
  }, [gl, scene, camera])
  if (done) return null
  return <mesh geometry={geo} material={mat} position={[0, -100, 0]} frustumCulled={false} />
}

export function Bridge() {
  const panes = useRef<THREE.InstancedMesh>(null)
  const frames = useMemo(frameGeometry, [])
  const structure = useMemo(structureGeometry, [])
  const abyss = useMemo(abyssTexture, [])
  const steps = useGame((s) => s.log.filter((e) => e.kind === 'step').length)
  const knownPair = useGame((s) => s.know?.pair ?? -1)
  const phase = useGame((s) => s.phase)
  /** Steps already resolved when this bridge mounted show broken without replaying. */
  const seen = useRef(steps)
  /** How many resolved steps have had their landing (panes break on landing, not on the result). */
  const [landed, setLanded] = useState(steps)

  const resolved = useGame.getState().log.flatMap((e) => (e.kind === 'step' ? [e] : []))

  useLayoutEffect(() => {
    const mesh = panes.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const mine = new Set(knownPair >= 0 ? stepsOfPair(knownPair) : [])
    const know = useGame.getState().know
    const fcol = frames.getAttribute('color') as THREE.BufferAttribute
    for (let step = 0; step < STEPS; step++)
      for (const side of [0, 1] as Side[]) {
        const i = paneIndex(step, side)
        const at = resolved.findIndex((e) => e.step === step)
        const r = at >= 0 && at < landed ? resolved[at] : undefined
        const broken = r && r.safe !== side
        m.makeScale(broken ? 0 : 1, 1, broken ? 0 : 1)
        m.setPosition(paneX(side), 0, stepZ(step))
        mesh.setMatrixAt(i, m)
        const mineSafe = know && mine.has(step) && know.sides[step === stepsOfPair(knownPair)[0] ? 0 : 1] === side
        mesh.setColorAt(i, r && !broken ? COLORS.safe : mineSafe ? COLORS.mineFill : COLORS.pane)
        const fc = broken ? COLORS.gone : mineSafe ? COLORS.mine : r ? COLORS.frameSafe : COLORS.frame
        for (let v = 0; v < 8; v++) fcol.setXYZ(i * 8 + v, fc.r, fc.g, fc.b)
      }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    fcol.needsUpdate = true
  })

  useEffect(() => {
    if (steps <= seen.current) {
      seen.current = steps
      setLanded(steps)
      return
    }
    seen.current = steps
    const { log, you } = useGame.getState()
    const last = log.findLast((e) => e.kind === 'step')
    const t = setTimeout(
      () => {
        setLanded(steps)
        shatterSound()
        buzz([30, 40, 60])
      },
      (last && last.kind === 'step' ? breakAt(last, you) : 0.6) * 1000,
    )
    return () => clearTimeout(t)
  }, [steps])

  const fresh = resolved.slice(-1)[0]
  const end = phase === 'ended'
  const you = useGame((s) => s.you)

  return (
    <group>
      <instancedMesh ref={panes} args={[undefined, undefined, STEPS * 2]} frustumCulled={false}>
        <boxGeometry args={[PANE.w, PANE.h, PANE.d]} />
        <meshStandardMaterial transparent opacity={0.42} roughness={0.15} metalness={0.1} emissive="#0b4a52" emissiveIntensity={0.6} depthWrite={false} />
      </instancedMesh>
      <lineSegments geometry={frames}>
        <lineBasicMaterial vertexColors toneMapped={false} />
      </lineSegments>
      <mesh geometry={structure}>
        <meshStandardMaterial color="#1a2129" roughness={0.6} metalness={0.5} />
      </mesh>
      {resolved.map((r) =>
        r === fresh && !end ? <Shatter key={`${r.step}-${steps}`} step={r.step} side={(1 - r.safe) as Side} delay={breakAt(r, you)} /> : null,
      )}
      <mesh rotation-x={-Math.PI / 2} position={[0, -26, endZ() / 2]}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial map={abyss} transparent depthWrite={false} fog={false} />
      </mesh>
      <Dust />
      <WarmUp />
      <mesh position={[0, 0.02, endZ() - 0.2]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.9, 1.0, 40]} />
        <meshBasicMaterial color="#f5c24c" toneMapped={false} />
      </mesh>
    </group>
  )
}

function Dust() {
  const geo = useMemo(() => {
    const n = 260
    const p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * 22
      p[i * 3 + 1] = (Math.random() - 0.6) * 14
      p[i * 3 + 2] = endZ() * Math.random() * 1.2 + 6
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  const ref = useRef<THREE.Points>(null)
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.01
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.05} color="#7fd8e3" transparent opacity={0.55} depthWrite={false} />
    </points>
  )
}
