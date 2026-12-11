import * as THREE from 'three'
import { PANE } from './layout'

/**
 * One pane broken into radial shards around an impact point, merged into a single
 * geometry. Each vertex carries its shard's centre, velocity and spin; the vertex
 * shader moves them, so a whole shatter is one draw call and no CPU work.
 */
export function shardGeometry(seed: number): THREE.BufferGeometry {
  let s = seed >>> 0
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const w = PANE.w / 2
  const d = PANE.d / 2
  const ix = (rand() - 0.5) * w
  const iz = (rand() - 0.5) * d
  const rays = 11
  const angles = Array.from({ length: rays }, (_, i) => ((i + rand() * 0.6) / rays) * Math.PI * 2)
  const edge = (a: number): [number, number] => {
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    const t = Math.min(dx ? (dx > 0 ? w - ix : -w - ix) / dx : Infinity, dz ? (dz > 0 ? d - iz : -d - iz) / dz : Infinity)
    return [ix + dx * t, iz + dz * t]
  }
  const rings = [0.18, 0.5, 1]
  const pts = angles.map((a) => {
    const [ex, ez] = edge(a)
    return rings.map((r) => {
      const k = r === 1 ? 1 : r * (0.8 + rand() * 0.4)
      return [ix + (ex - ix) * k, iz + (ez - iz) * k] as [number, number]
    })
  })

  const pos: number[] = []
  const center: number[] = []
  const vel: number[] = []
  const spin: number[] = []
  const tri = (a: [number, number], b: [number, number], c: [number, number]) => {
    const cx = (a[0] + b[0] + c[0]) / 3
    const cz = (a[1] + b[1] + c[1]) / 3
    const out = Math.hypot(cx - ix, cz - iz) + 0.1
    const v = [((cx - ix) / out) * (0.6 + rand()), 0.4 + rand() * 1.2, ((cz - iz) / out) * (0.6 + rand())]
    const sp = [rand() - 0.5, rand() - 0.5, rand() - 0.5, 3 + rand() * 9]
    for (const p of [a, b, c]) {
      pos.push(p[0] - cx, 0, p[1] - cz)
      center.push(cx, 0, cz)
      vel.push(...v)
      spin.push(...sp)
    }
  }
  for (let i = 0; i < rays; i++) {
    const n = (i + 1) % rays
    const imp: [number, number] = [ix, iz]
    tri(imp, pts[i][0], pts[n][0])
    for (let r = 0; r < rings.length - 1; r++) {
      tri(pts[i][r], pts[i][r + 1], pts[n][r + 1])
      tri(pts[i][r], pts[n][r + 1], pts[n][r])
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3))
  g.setAttribute('aVel', new THREE.Float32BufferAttribute(vel, 3))
  g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 4))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40)
  return g
}

export function shardMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color('#bff6fb') } },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter; attribute vec3 aVel; attribute vec4 aSpin;
      uniform float uT; varying float vFade; varying float vShade;
      vec3 rot(vec3 p, vec3 axis, float a) {
        axis = normalize(axis + 1e-4);
        return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1.0 - cos(a));
      }
      void main() {
        float t = uT;
        vec3 p = rot(position, aSpin.xyz, aSpin.w * t);
        p += aCenter + aVel * t * 2.2 + vec3(0.0, -6.5 * t * t, 0.0);
        vFade = 1.0 - smoothstep(1.2, 2.2, t);
        vShade = 0.6 + 0.4 * abs(sin(aSpin.w * t + aSpin.x * 6.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vFade; varying float vShade;
      void main() { gl_FragColor = vec4(uColor * vShade + 0.15, 0.75 * vFade); }`,
  })
}
