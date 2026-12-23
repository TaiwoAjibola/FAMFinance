import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowDownCircle, ArrowRight, ArrowUpCircle, PiggyBank, Shield, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { prefersReducedMotion } from './shared'

interface Step {
  icon: LucideIcon
  step: string
  title: string
  text: string
  visual: ReactNode
}

const STEPS: Step[] = [
  {
    icon: ArrowDownCircle,
    step: '01',
    title: 'Money in',
    text: 'Name what is expected: salary, side income, support. Record what actually arrives. Partial payments are welcome.',
    visual: (
      <dl className="mt-5 space-y-2 text-sm">
        <div className="flex justify-between border-t border-white/10 pt-3">
          <dt className="text-text-light">Expected</dt>
          <dd className="tabular-nums text-white">₦510,000</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-text-light">Received</dt>
          <dd className="tabular-nums text-success-light">₦495,000</dd>
        </div>
      </dl>
    ),
  },
  {
    icon: Shield,
    step: '02',
    title: 'Give it a job',
    text: 'Split income into envelopes: spending, savings, debt, obligations, buffer, or buckets of your own.',
    visual: (
      <div className="mt-5 flex flex-wrap gap-2">
        {[
          ['Spending', '40%'],
          ['Savings', '20%'],
          ['Debt', '15%'],
          ['Obligations', '15%'],
          ['Buffer', '10%'],
        ].map(([label, pct]) => (
          <span key={label} className="rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs text-white">
            {label} <span className="tabular-nums font-semibold text-accent-light">{pct}</span>
          </span>
        ))}
      </div>
    ),
  },
  {
    icon: ArrowUpCircle,
    step: '03',
    title: 'Money out',
    text: 'Log expenses and transfers against funded envelopes, so nothing is spent twice and nothing stays hidden.',
    visual: (
      <dl className="mt-5 space-y-2 text-sm">
        <div className="flex justify-between border-t border-white/10 pt-3">
          <dt className="text-text-light">Groceries</dt>
          <dd className="tabular-nums text-white">−₦86,400</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-text-light">Transport</dt>
          <dd className="tabular-nums text-white">−₦32,000</dd>
        </div>
      </dl>
    ),
  },
  {
    icon: PiggyBank,
    step: '04',
    title: "What's left",
    text: 'The leftover is visible. Save it, spend it, move it, or plan for it. Your call, with the numbers in front of you.',
    visual: (
      <div className="mt-5 flex flex-wrap gap-2">
        {['Save it', 'Spend it', 'Move it', 'Plan it'].map((choice) => (
          <span key={choice} className="rounded-full bg-white/[0.07] px-3 py-1.5 text-xs text-white">
            {choice}
          </span>
        ))}
      </div>
    ),
  },
]

/**
 * The four moves as a pinned horizontal journey. On desktop the tall
 * wrapper pins and vertical scroll drives the track sideways (rAF-lerped
 * through the --jx custom property, plus a --flowp progress fill). Mobile
 * gets a snap-scroll row; reduced motion gets a plain static row.
 */
export function MonthFlow() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const lineRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    let running = true
    let offset = 0
    const loop = () => {
      if (!running) return
      const wrap = wrapRef.current
      const track = trackRef.current
      if (wrap && track && window.innerWidth >= 1024) {
        const rect = wrap.getBoundingClientRect()
        const total = wrap.offsetHeight - window.innerHeight
        const local = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 0
        const travel = Math.max(0, track.scrollWidth - window.innerWidth + 48)
        offset += (-local * travel - offset) * 0.14
        track.style.setProperty('--jx', `${offset.toFixed(1)}px`)
        if (lineRef.current) lineRef.current.style.transform = `scaleX(${local})`
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      running = false
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div ref={wrapRef} className="journey-wrap relative">
      <div className="journey-sticky flex flex-col justify-center">
        <div
          ref={trackRef}
          className="journey-track flex w-full snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 pt-10 sm:px-6 lg:snap-none lg:overflow-visible lg:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] lg:pb-0 lg:pt-0"
          aria-label="The four moves"
        >
          {STEPS.map((s) => (
            <article
              key={s.step}
              className="relative w-[82vw] max-w-sm shrink-0 snap-center overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-7 transition-transform duration-300 hover:-translate-y-1.5 lg:w-[25rem] lg:max-w-none"
            >
              <span
                aria-hidden
                className="font-landing pointer-events-none absolute -right-2 -top-6 select-none text-[7rem] font-extrabold leading-none text-white/[0.05]"
              >
                {s.step}
              </span>
              <div className="flex items-center justify-between">
                <span className="tabular-nums text-sm font-bold text-accent">{s.step}</span>
                <s.icon className="h-6 w-6 text-text-light" aria-hidden />
              </div>
              <h3 className="mt-10 font-landing text-3xl font-bold tracking-tight text-white">{s.title}</h3>
              <p className="mt-3 min-h-[5.5rem] text-sm leading-relaxed text-text-light">{s.text}</p>
              {s.visual}
            </article>
          ))}
          <div className="flex w-[82vw] max-w-sm shrink-0 snap-center items-center lg:w-[18rem] lg:max-w-none">
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent-light active:-translate-y-px"
            >
              Try it with your month <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-10 hidden w-full max-w-6xl px-6 lg:block" aria-hidden>
          <div className="flex items-center gap-3">
            <Wallet className="h-4 w-4 shrink-0 text-text-light" />
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
              <div ref={lineRef} className="h-full origin-left scale-x-0 rounded-full bg-accent" />
            </div>
            <span className="text-xs text-text-light">One month, left to right</span>
          </div>
        </div>
      </div>
    </div>
  )
}
