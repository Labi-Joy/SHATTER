interface Props {
  color: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  dead?: boolean
  ring?: 'blood' | 'gold' | null
}

const PX = { xs: 24, sm: 32, md: 44, lg: 64 }

/** The crew's robot head, drawn to match the 3D model: dome, visor, chin. */
function Head({ color, dead }: { color: string; dead?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className="size-[72%]" aria-hidden>
      <path d="M6 17c0-6.1 4.5-10.5 10-10.5S26 10.9 26 17v3.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill={color} />
      <rect x="9" y="13.5" width="14" height="5" rx="1" fill="#0c1117" />
      {dead ? (
        <path d="M11.5 14.5l3 3m0-3-3 3M17.5 14.5l3 3m0-3-3 3" stroke="#ff3b4e" strokeWidth="1.4" strokeLinecap="round" />
      ) : (
        <>
          <rect x="11" y="15" width="3.2" height="2" fill="#bff6fb" />
          <rect x="17.8" y="15" width="3.2" height="2" fill="#bff6fb" />
        </>
      )}
      <path d="M11 22.5h10l-1.2 3.5h-7.6z" fill={color} opacity="0.75" />
      <rect x="15.2" y="3" width="1.6" height="4" fill={color} />
    </svg>
  )
}

export function Avatar({ color, size = 'md', dead, ring }: Props) {
  const px = PX[size]
  return (
    <span
      className={`cut-sm cut relative grid shrink-0 place-items-center ${dead ? 'opacity-45 grayscale' : ''}`}
      style={{
        width: px,
        height: px,
        background: ring ? (ring === 'blood' ? '#ff3b4e' : '#f5c24c') : `color-mix(in srgb, ${color} 16%, #0c1117)`,
      }}
    >
      <span className="cut-sm cut absolute inset-[2px] grid place-items-center" style={{ background: `color-mix(in srgb, ${color} 16%, #0c1117)` }}>
        <Head color={color} dead={dead} />
      </span>
    </span>
  )
}
