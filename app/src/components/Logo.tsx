/** The wordmark. The one place the interface is allowed to glow. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <h1 className={`display relative leading-none font-bold tracking-tight select-none [filter:drop-shadow(0_0_18px_rgb(79_227_240/0.28))] ${className}`} aria-label="Shatter">
      <span className="block text-frost" style={{ clipPath: 'polygon(0 0, 58% 0, 47% 100%, 0 100%)' }}>
        SHATTER
      </span>
      <span
        aria-hidden
        className="absolute inset-0 translate-x-[0.04em] translate-y-[0.03em] rotate-[1.5deg] text-blood"
        style={{ clipPath: 'polygon(58.5% 0, 100% 0, 100% 100%, 47.5% 100%)' }}
      >
        SHATTER
      </span>
    </h1>
  )
}
