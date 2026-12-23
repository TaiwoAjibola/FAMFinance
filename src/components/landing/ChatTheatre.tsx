import { useEffect, useRef, useState } from 'react'
import { ngn, prefersReducedMotion, useInViewOnce } from './shared'

interface Msg {
  role: 'user' | 'fam'
  text: string
}

const SCRIPT: Msg[] = [
  { role: 'user', text: 'Where did most of our money go this month?' },
  {
    role: 'fam',
    text: `Groceries led the month at ${ngn(86400)}. Transport and utilities followed. Total recorded spending: ${ngn(159600)}.`,
  },
  { role: 'user', text: 'Can we still save ₦100,000 before month end?' },
  {
    role: 'fam',
    text: `Yes. ${ngn(335400)} is still accounted for, and your Savings envelope holds ${ngn(99000)}. One small top-up closes the gap.`,
  },
]

/**
 * Ask Fam, staged as a short looping theatre piece: the question appears,
 * the answer types itself out, then the scene resets. Pauses off-screen
 * and renders the full conversation statically under reduced motion.
 */
export function ChatTheatre() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>(0.35)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? SCRIPT.length : 0))
  const [typing, setTyping] = useState('')

  useEffect(() => {
    if (!inView) return
    if (prefersReducedMotion()) return
    let cancelled = false
    let timer = 0
    let step = 0
    let charTimer = 0

    const schedule = (fn: () => void, ms: number) => {
      timer = window.setTimeout(() => {
        if (!cancelled) fn()
      }, ms)
    }

    const playStep = () => {
      if (cancelled) return
      if (step >= SCRIPT.length) {
        schedule(() => {
          step = 0
          setShown(0)
          setTyping('')
          playStep()
        }, 4200)
        return
      }
      const msg = SCRIPT[step]
      if (msg.role === 'user') {
        setShown(step + 1)
        step += 1
        schedule(playStep, 1100)
      } else {
        setShown(step)
        let i = 0
        setTyping('')
        charTimer = window.setInterval(() => {
          if (cancelled) return
          i += 2
          setTyping(msg.text.slice(0, i))
          if (i >= msg.text.length) {
            window.clearInterval(charTimer)
            setShown(step + 1)
            setTyping('')
            step += 1
            schedule(playStep, 1500)
          }
        }, 22) as unknown as number
      }
    }
    const kickoff = window.setTimeout(() => {
      if (!cancelled) playStep()
    }, 450)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.clearTimeout(kickoff)
      window.clearInterval(charTimer)
    }
  }, [inView])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [shown, typing])

  const typingRole = shown < SCRIPT.length ? SCRIPT[shown] : null

  return (
    <div
      ref={ref}
      className="rounded-3xl border border-white/12 bg-white/[0.04] p-5 shadow-2xl shadow-black/30 sm:p-6"
      aria-label="Example Ask Fam conversation"
    >
      <div ref={scrollRef} className="h-[21rem] space-y-3 overflow-hidden sm:h-[19rem]">
        {SCRIPT.slice(0, shown).map((msg, i) => (
          <div key={i} className={`ask-turn-enter ${msg.role === 'user' ? 'flex justify-end' : 'flex items-start gap-2.5'}`}>
            {msg.role === 'fam' && (
              <span
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cta/25 font-landing text-lg font-bold italic text-cta-light"
              >
                F
              </span>
            )}
            <p
              className={
                msg.role === 'user'
                  ? 'max-w-[85%] rounded-2xl rounded-tr-sm bg-cta px-3.5 py-2.5 text-sm leading-relaxed text-white'
                  : 'max-w-[85%] rounded-2xl rounded-tl-sm bg-white/[0.06] px-3.5 py-2.5 text-sm leading-relaxed text-white'
              }
            >
              {msg.text}
            </p>
          </div>
        ))}

        {typingRole?.role === 'fam' && (
          <div className="ask-turn-enter flex items-start gap-2.5" aria-hidden>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cta/25 font-landing text-lg font-bold italic text-cta-light">
              F
            </span>
            <p className="min-h-[2.5rem] max-w-[85%] rounded-2xl rounded-tl-sm bg-white/[0.06] px-3.5 py-2.5 text-sm leading-relaxed text-white">
              {typing}
              <span className="ask-dot ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 bg-cta-light" />
            </p>
          </div>
        )}
      </div>
      <p className="mt-4 border-t border-white/10 pt-3 text-[11px] text-text-light">
        Example figures. In the app, answers come only from records your household saved.
      </p>
    </div>
  )
}
