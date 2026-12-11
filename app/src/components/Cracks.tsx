import { useMemo } from 'react'

/** Glass cracks radiating from one impact point, as SVG lines. Same seed, same cracks. */
export function Cracks({ seed = 7, x = 50, y = 46, className = '', color = 'currentColor' }: { seed?: number; x?: number; y?: number; className?: string; color?: string }) {
  const d = useMemo(() => {
    let s = seed >>> 0
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    const paths: string[] = []
    const rays = 17
    const tips: [number, number][][] = []
    for (let i = 0; i < rays; i++) {
      const a = ((i + r() * 0.7) / rays) * Math.PI * 2
      let px = x
      let py = y
      const pts: [number, number][] = [[px, py]]
      let len = 0
      const reach = 70 + r() * 40
      while (len < reach) {
        const seg = 4 + r() * 9
        const aa = a + (r() - 0.5) * 0.5
        px += Math.cos(aa) * seg
        py += Math.sin(aa) * seg
        len += seg
        pts.push([px, py])
      }
      tips.push(pts)
      paths.push('M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L'))
    }
    for (const ring of [1, 2, 3, 5]) {
      for (let i = 0; i < rays; i++) {
        if (r() < 0.3) continue
        const a = tips[i][Math.min(ring, tips[i].length - 1)]
        const b = tips[(i + 1) % rays][Math.min(ring + (r() < 0.5 ? 1 : 0), tips[(i + 1) % rays].length - 1)]
        paths.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`)
      }
    }
    return paths.join('')
  }, [seed, x, y])
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth="0.35" vectorEffect="non-scaling-stroke" strokeLinejoin="bevel" />
    </svg>
  )
}
