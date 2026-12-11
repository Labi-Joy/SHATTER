/** The helmet from the reference art in a hexagonal frame, edged in the player's skin colour. */
export function Portrait({ color, size = 112 }: { color: string; size?: number }) {
  const hex = 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0 50%)'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className="absolute inset-0" style={{ clipPath: hex, background: color }} />
      <div className="absolute inset-[3px] grid place-items-center" style={{ clipPath: hex, background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${color} 28%, #0c1117), #05070a 75%)` }}>
        <img src="/art/helmet.webp" alt="" className="h-[78%] w-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" draggable={false} />
      </div>
    </div>
  )
}
