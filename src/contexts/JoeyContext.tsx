import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { JoeyState } from '@/assets/joey'

export type { JoeyState }

export interface JoeyTriggerOptions {
  /**
   * How long to hold the state before returning to `idle`.
   * - `undefined`: use the state's default duration (transient states) or
   *   stay put (persistent states)
   * - `0` / `Infinity`: hold until something else triggers
   * - positive number: milliseconds
   */
  ms?: number
}

/** States that hold until told otherwise (animations tied to an activity). */
const PERSISTENT: ReadonlySet<JoeyState> = new Set(['idle', 'wave', 'walk', 'aiListen', 'aiTalk'])

/** Default hold time for one-shot moments, in milliseconds. */
const DEFAULT_MS: Partial<Record<JoeyState, number>> = {
  income: 2800,
  expense: 2400,
  celebrate: 3200,
  budget: 2600,
  account: 2600,
  debt: 2800,
}

interface JoeyContextValue {
  state: JoeyState
  /** Increments on every trigger — lets JoeyMascot replay pop/coin effects. */
  burst: number
  /** Ask Joey to feel a way. Transient states ease back to idle on their own. */
  trigger: (state: JoeyState, options?: JoeyTriggerOptions) => void
  /** Back to calm. */
  calm: () => void
}

const JoeyContext = createContext<JoeyContextValue | null>(null)

/**
 * Global Joey state. Any page or action can call `useMascot().trigger(...)`
 * (or `calm()`) and every mounted JoeyMascot reacts — the floating companion
 * in the app shell listens everywhere, landing-page Joey listens locally.
 */
export function JoeyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<JoeyState>('idle')
  const [burst, setBurst] = useState(0)
  const timer = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const trigger = useCallback(
    (next: JoeyState, options?: JoeyTriggerOptions) => {
      clearTimer()
      setState(next)
      setBurst((b) => b + 1)

      const ms =
        options?.ms !== undefined
          ? options.ms
          : PERSISTENT.has(next)
            ? 0
            : (DEFAULT_MS[next] ?? 2600)
      if (ms > 0 && Number.isFinite(ms)) {
        timer.current = window.setTimeout(() => {
          timer.current = null
          setState('idle')
        }, ms)
      }
    },
    [clearTimer]
  )

  const calm = useCallback(() => {
    clearTimer()
    setState('idle')
    setBurst((b) => b + 1)
  }, [clearTimer])

  const value = useMemo(
    () => ({ state, burst, trigger, calm }),
    [state, burst, trigger, calm]
  )

  return <JoeyContext.Provider value={value}>{children}</JoeyContext.Provider>
}

/** Primary hook. Throws outside JoeyProvider so wiring mistakes are loud. */
export function useJoey(): JoeyContextValue {
  const value = useContext(JoeyContext)
  if (!value) throw new Error('useJoey must be used inside JoeyProvider')
  return value
}

/** Spec-named alias: `const { trigger } = useMascot()`. */
export const useMascot = useJoey

/** Optional variant for components that render outside the provider tree. */
export function useJoeyOptional(): JoeyContextValue | null {
  return useContext(JoeyContext)
}
