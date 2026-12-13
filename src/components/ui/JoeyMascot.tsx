import { useEffect, useMemo, useRef, useState } from 'react'
import { clsx } from 'clsx'
import { getJoeySrc, type JoeyState } from '@/assets/joey'
import { useJoeyOptional } from '@/contexts/JoeyContext'

export type { JoeyState }

const STATE_ALT: Record<JoeyState, string> = {
  idle: 'Joey the kangaroo standing by',
  wave: 'Joey waving hello',
  walk: 'Joey walking',
  income: 'Joey holding a gold coin',
  expense: 'Joey holding a payment card',
  celebrate: 'Joey celebrating',
  budget: 'Joey planning the budget',
  account: 'Joey giving a thumbs up',
  debt: 'Joey holding a paid receipt',
  aiListen: 'Joey listening',
  aiTalk: 'Joey answering',
}

const STATE_ANIMATION: Record<JoeyState, string> = {
  idle: 'joey-breathe',
  wave: 'joey-wave',
  walk: 'joey-walk',
  income: 'joey-income',
  expense: 'joey-expense',
  celebrate: 'joey-celebrate',
  budget: 'joey-budget',
  account: 'joey-account',
  debt: 'joey-debt',
  aiListen: 'joey-listen',
  aiTalk: 'joey-talk',
}

const COIN_STATES: ReadonlySet<JoeyState> = new Set(['income', 'celebrate'])

interface CoinSpec {
  left: string
  tx: string
  ty: string
  size: number
  delay: number
  duration: number
}

function buildCoins(seed: number): CoinSpec[] {
  // Deterministic-ish per burst so particles replay fresh on each trigger.
  let s = seed * 7919 + 13
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
  return Array.from({ length: 10 }, () => ({
    left: `${18 + rand() * 64}%`,
    tx: `${Math.round((rand() - 0.5) * 90)}px`,
    ty: `${-40 - Math.round(rand() * 70)}px`,
    size: 10 + Math.round(rand() * 10),
    delay: Math.round(rand() * 350),
    duration: 1100 + Math.round(rand() * 500),
  }))
}

interface JoeyMascotProps {
  /** Override the global state (e.g. landing page section poses). */
  state?: JoeyState
  /** Rendered height in pixels. */
  size?: number
  className?: string
  decorative?: boolean
  /** Gentle cursor tilt (ignored for small instances by default). */
  tilt?: boolean
  /** Gold-coin burst on income/celebrate. Defaults to on. */
  coins?: boolean
  /** Load eagerly (hero). */
  eager?: boolean
}

/**
 * Joey the kangaroo, alive. Three transform layers keep the physics honest
 * at 60fps (transform/opacity only, GPU-composited):
 *   outer  — cursor tilt (rAF-lerped, applied via ref, never re-renders)
 *   middle — volume-preserving squash-and-stretch pop on every state change
 *   inner  — per-state loop (breathe, walk bob, celebrate hop, ...)
 * The artwork is transparent WebP, so Joey sits on any surface with no box.
 */
export function JoeyMascot({
  state: stateProp,
  size = 120,
  className,
  decorative = false,
  tilt,
  coins = true,
  eager = false,
}: JoeyMascotProps) {
  const joey = useJoeyOptional()
  const state: JoeyState = stateProp ?? joey?.state ?? 'idle'
  const burst = stateProp ? 0 : (joey?.burst ?? 0)

  const tiltEnabled = tilt ?? size >= 96
  const tiltRef = useRef<HTMLDivElement>(null)
  const target = useRef({ x: 0, y: 0 })
  const current = useRef({ x: 0, y: 0 })

  const [popKey, setPopKey] = useState(0)
  const prevState = useRef(state)
  useEffect(() => {
    if (prevState.current !== state || burst > 0) {
      prevState.current = state
      setPopKey((k) => k + 1)
    }
  }, [state, burst])

  // Cursor tilt: track the pointer, lerp toward it in rAF. Direct style
  // writes keep React out of the 60fps path entirely.
  useEffect(() => {
    if (!tiltEnabled) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let raf = 0
    let running = true
    const onMove = (event: PointerEvent) => {
      const el = tiltRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      target.current = {
        x: Math.max(-1, Math.min(1, (event.clientX - cx) / (window.innerWidth / 2))),
        y: Math.max(-1, Math.min(1, (event.clientY - cy) / (window.innerHeight / 2))),
      }
    }
    const loop = () => {
      if (!running) return
      current.current.x += (target.current.x - current.current.x) * 0.08
      current.current.y += (target.current.y - current.current.y) * 0.08
      const el = tiltRef.current
      if (el) {
        el.style.transform = `perspective(700px) rotateY(${(current.current.x * 7).toFixed(2)}deg) rotateX(${(-current.current.y * 5).toFixed(2)}deg)`
      }
      raf = requestAnimationFrame(loop)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    raf = requestAnimationFrame(loop)
    return () => {
      running = false
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [tiltEnabled])

  const src = getJoeySrc(state)
  const coinSpecs = useMemo(
    () => (coins && COIN_STATES.has(state) ? buildCoins(popKey + 1) : []),
    [coins, state, popKey]
  )

  if (!src) return null

  return (
    <div
      className={clsx('relative select-none', className)}
      style={{ height: size, width: size }}
      aria-hidden={decorative || undefined}
    >
      <div ref={tiltRef} className="h-full w-full will-change-transform">
        <div key={popKey} className={clsx('h-full w-full', popKey > 0 && 'joey-pop')}>
          <div className={clsx('h-full w-full', STATE_ANIMATION[state])}>
            <img
              src={src}
              alt={decorative ? '' : STATE_ALT[state]}
              width={size}
              height={size}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              className="h-full w-full object-contain object-bottom drop-shadow-[0_10px_16px_rgba(15,23,42,0.18)]"
            />
          </div>
        </div>
      </div>

      {coinSpecs.map((coin, i) => (
        <span
          key={`${popKey}-${i}`}
          aria-hidden
          className="joey-coin"
          style={
            {
              left: coin.left,
              width: coin.size,
              height: coin.size,
              animationDelay: `${coin.delay}ms`,
              animationDuration: `${coin.duration}ms`,
              '--coin-tx': coin.tx,
              '--coin-ty': coin.ty,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}
