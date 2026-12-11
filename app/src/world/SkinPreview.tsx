import { useGLTF } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { ROBOT_URL } from './Robot'

function Model({ color }: { color: string }) {
  const { scene, animations } = useGLTF(ROBOT_URL)
  const model = useMemo(() => clone(scene), [scene])
  const mixer = useMemo(() => new THREE.AnimationMixer(model), [model])
  const spin = useRef<THREE.Group>(null)
  useEffect(() => {
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const src = mesh.material as THREE.MeshStandardMaterial
      if (src.name === 'Main' || src.name === 'Grey') {
        const mat = src.clone()
        mat.color.set(src.name === 'Main' ? color : '#2a333d')
        mesh.material = mat
      }
    })
  }, [model, color])
  useEffect(() => {
    const idle = animations.find((a) => a.name === 'Idle')
    if (idle) mixer.clipAction(idle).play()
    return () => {
      mixer.stopAllAction()
    }
  }, [animations, mixer])
  useFrame((_, dt) => {
    mixer.update(dt)
    if (spin.current) spin.current.rotation.y += dt * 0.5
  })
  return (
    <group ref={spin}>
      <primitive object={model} scale={0.25} position={[0, -1.04, 0]} />
    </group>
  )
}

/** Your robot in the chosen paint, turning on a holo pedestal. */
export default function SkinPreview({ color }: { color: string }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ fov: 35, position: [0, -0.25, 4.4] }} gl={{ antialias: true }}>
      <hemisphereLight args={['#bfe9ff', '#0a0306', 0.9]} />
      <directionalLight position={[3, 5, 4]} intensity={1.8} />
      <pointLight position={[0, -0.6, 1]} intensity={6} color="#4fe3f0" distance={4} />
      <Model color={color} />
      <mesh position={[0, -1.12, 0]}>
        <cylinderGeometry args={[1.05, 1.2, 0.16, 6]} />
        <meshStandardMaterial color="#10171d" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, -1.03, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.85, 0.95, 6]} />
        <meshBasicMaterial color="#4fe3f0" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.9, 0.9, 2.1, 6, 1, true]} />
        <meshBasicMaterial color="#4fe3f0" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </Canvas>
  )
}
