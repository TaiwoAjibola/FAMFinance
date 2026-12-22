import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  HandCoins,
  Pencil,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { Wordmark } from '@/components/ui/Wordmark'
import { MonthFlow } from '@/components/landing/MonthFlow'
import { EnvelopePlayground } from '@/components/landing/EnvelopePlayground'
import { ChatTheatre } from '@/components/landing/ChatTheatre'
import { Reveal, ngn, prefersReducedMotion, useCountUp, useInViewOnce } from '@/components/landing/shared'

/**
 * FamFinance landing page (2026 redesign).
 * Design read: premium consumer landing for households, warm and playful
 * trust-first fintech, leaning toward Bricolage Grotesque display + Outfit
 * body with Space Mono numerals — a landing-only type system over the app
 * baseline (Fraunces/Figtree). Architecture is scroll-storytelling in
 * chapters: kinetic hero, marquee, problem, pinned month-flow journey,
 * interactive envelope playground, household roles, Ask Fam theatre, FAQ,
 * climax CTA. All motion is transform/opacity, ref-driven, and collapses
 * under prefers-reduced-motion.
 */

const LANDING_FONT = "'Bricolage Grotesque', 'Figtree', sans-serif"

const FAQS = [
  {
    q: 'Where does the money go?',
    a: 'Income is split into envelopes — spending, savings, debt, obligations, buffer — or custom buckets you design. Envelopes plan and earmark; they do not move balances on their own. Record the money out and envelopes tell you what is still available.',
  },
  {
    q: 'What if income is late or only partially arrives?',
    a: 'Plans are built from expected income, while what actually lands in the account is recorded as it comes in. The plan and the bankbook stay honest with each other.',
  },
  {
    q: 'How do debt repayments work?',
    a: 'You can repay in bits — any amount, on any date — and the debt view keeps the remaining balance straight. Each repayment is recorded like an expense so it flows through the envelopes correctly.',
  },
  {
    q: 'Who can see what in my household?',
    a: 'Everyone you invite shares one picture, with a role to match. Editors can record income, expenses, and transfers together. Viewers follow along read-only. Access stays inside the household you created.',
  },
  {
    q: 'What does Ask Fam actually do?',
    a: 'Ask Fam answers from the figures your household has recorded — where money went, what is left, what needs attention. It is a friendly layer on top of your ledger, not a financial advisor.',
  },
]

const HERO_PHRASES = [
  'rent-day weeks.',
  'school-fee season.',
  'payday months.',
  'market-run days.',
  'December plans.',
  'the quiet months.',
]

/** Zigzag bottom edge for the paper receipts in the problem chapter. */
function zigzagClip(teeth = 14): string {
  const pts: string[] = ['0 0', '100% 0', '100% calc(100% - 8px)']
  for (let i = 1; i <= teeth; i++) {
    const x = ((teeth - i + 0.5) / teeth) * 100
    const y = i % 2 === 1 ? '100%' : 'calc(100% - 8px)'
    pts.push(`${x.toFixed(2)}% ${y}`)
  }
  pts.push('0 calc(100% - 8px)')
  return `polygon(${pts.join(', ')})`
}

/** Kinetic rotating final line of the hero headline. */
function RotatingWord() {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % HERO_PHRASES.length), 2600)
    return () => window.clearInterval(id)
  }, [])
  return (
    <span
      className="font-landing block overflow-hidden pb-3 pt-1 text-[clamp(1.9rem,5vw,3.6rem)] font-extrabold leading-[1.25] tracking-tight"
      aria-live="polite"
    >
      <span className="sr-only">Made for every kind of month: rent day, school fees, payday, December, and the quiet months.</span>
      <span
        key={index}
        aria-hidden
        className="lp-word-in inline-block text-transparent [-webkit-text-stroke:2px_#F59E0B]"
      >
        {HERO_PHRASES[index]}
      </span>
    </span>
  )
}

/** Full-width transaction tape under the hero CTAs (reverse marquee). */
function TapeStrip() {
  const items: { label: string; amount: string; tone: string }[] = [
    { label: 'Salary in', amount: '+₦450,000', tone: 'text-success-light' },
    { label: 'Groceries', amount: '−₦86,400', tone: 'text-white' },
    { label: 'Side income', amount: '+₦45,000', tone: 'text-success-light' },
    { label: 'Transport', amount: '−₦32,000', tone: 'text-white' },
    { label: 'Debt repaid', amount: '−₦50,000', tone: 'text-white' },
    { label: 'School fees · planned', amount: '₦120,000', tone: 'text-accent-light' },
    { label: 'Saved', amount: '₦99,000', tone: 'text-accent-light' },
    { label: "What's left", amount: '₦335,400', tone: 'text-white' },
  ]
  return (
    <div className="overflow-hidden border-y border-white/10 bg-white/[0.03] py-3.5" aria-label="Example month of transactions">
      <div className="lp-marquee-track lp-marquee-reverse flex w-max items-center gap-10 pr-10">
        {[0, 1].map((copy) => (
          <span key={copy} className="flex items-center gap-10" aria-hidden={copy === 1}>
            {items.map((item) => (
              <span key={`${copy}-${item.label}`} className="flex items-baseline gap-2.5 whitespace-nowrap text-sm">
                <span className="text-text-light">{item.label}</span>
                <span className={`tabular-nums font-semibold ${item.tone}`}>{item.amount}</span>
                <span className="ml-6 h-1.5 w-1.5 rotate-45 bg-accent/70" aria-hidden />
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}

function KineticChips() {
  const chips: { label: string; className: string; rot: string }[] = [
    { label: 'School fees · planned', className: 'left-[3%] top-[22%]', rot: '-6deg' },
    { label: 'Extra cash · received', className: 'right-[3%] top-[34%]', rot: '5deg' },
    { label: 'Debt · ₦50,000 to go', className: 'left-[7%] bottom-[20%]', rot: '4deg' },
  ]
  return (
    <>
      {chips.map((chip) => (
        <span
          key={chip.label}
          aria-hidden
          className={`lp-float absolute hidden rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur-sm xl:block ${chip.className}`}
          style={{ '--lp-rot': chip.rot } as React.CSSProperties}
        >
          {chip.label}
        </span>
      ))}
    </>
  )
}

function Counters() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>(0.3)
  const moves = useCountUp(4, inView, 900)
  const envelopes = useCountUp(5, inView, 1000)
  const roles = useCountUp(2, inView, 800)
  const stats = [
    { value: moves, suffix: '', label: 'moves every month, in order' },
    { value: envelopes, suffix: '', label: 'envelope buckets, or your own' },
    { value: roles, suffix: '', label: 'roles in one shared household' },
    { value: 0, suffix: '', label: 'spreadsheets to maintain' },
  ]
  return (
    <div ref={ref} className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-primary px-6 py-8 text-center sm:py-10">
          <p className="tabular-nums font-landing text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
            {s.value}
            {s.suffix}
          </p>
          <p className="mx-auto mt-2 max-w-[16ch] text-sm leading-snug text-text-light">{s.label}</p>
        </div>
      ))}
    </div>
  )
}

/** Editor vs Viewer preview: flip the role and watch the controls respond. */
function HouseholdRoles() {
  const [role, setRole] = useState<'editor' | 'viewer'>('editor')
  const isEditor = role === 'editor'
  return (
    <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <Users className="h-4 w-4 text-accent" aria-hidden /> One household, two seats
        </p>
        <div className="flex rounded-full border border-white/15 p-0.5" role="tablist" aria-label="Preview a role">
          {(['editor', 'viewer'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={role === r}
              onClick={() => setRole(r)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                role === r ? 'bg-accent text-primary' : 'text-text-light hover:text-white'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-3 text-sm">
        <div className="flex items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3">
          <span className="flex items-center gap-2 text-text-light">
            <Pencil className={`h-4 w-4 ${isEditor ? 'text-success-light' : 'text-text-light'}`} aria-hidden />
            Record income and expenses
          </span>
          <span className={isEditor ? 'font-medium text-success-light' : 'text-text-light'}>{isEditor ? 'On' : 'Read only'}</span>
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3">
          <span className="flex items-center gap-2 text-text-light">
            <HandCoins className={`h-4 w-4 ${isEditor ? 'text-success-light' : 'text-text-light'}`} aria-hidden />
            Repay a debt in bits
          </span>
          <span className={isEditor ? 'font-medium text-success-light' : 'text-text-light'}>{isEditor ? 'On' : 'Read only'}</span>
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3">
          <span className="flex items-center gap-2 text-text-light">
            <Eye className="h-4 w-4 text-accent-light" aria-hidden />
            See what&rsquo;s left
          </span>
          <span className="font-medium text-accent-light">Always</span>
        </div>
      </div>

      <p className="mt-5 text-sm leading-relaxed text-text-light" aria-live="polite">
        {isEditor
          ? 'Editors record together, so both partners keep the same truth.'
          : 'Viewers follow the plan without changing a naira. Perfect for grandparents and teens.'}
      </p>
    </div>
  )
}

export function LandingPage() {
  const progressRef = useRef<HTMLDivElement>(null)
  const orbRefs = useRef<Array<HTMLDivElement | null>>([])

  // Scroll progress + hero parallax orbs in one ref-driven rAF loop.
  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    let running = true
    const loop = () => {
      if (!running) return
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
      const depths = [0.05, -0.09, 0.12]
      orbRefs.current.forEach((el, i) => {
        if (el) el.style.transform = `translateY(${(-window.scrollY * (depths[i] ?? 0.08)).toFixed(1)}px)`
      })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      running = false
      cancelAnimationFrame(raf)
    }
  }, [])

  const marqueeItems = ['Money in', 'Give it a job', 'Money out', "What's left"]

  return (
    <div className="min-h-screen bg-primary font-outfit text-white">
      {/* Scroll progress */}
      <div className="fixed inset-x-0 top-0 z-50 h-0.5 bg-transparent" aria-hidden>
        <div ref={progressRef} className="h-full origin-left scale-x-0 bg-accent" />
      </div>

      {/* Floating nav */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-primary/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="FamFinance home">
            <Wordmark size="md" tone="dark" style={{ fontFamily: LANDING_FONT }} />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-text-light lg:flex" aria-label="Sections">
            <a href="#how" className="transition-colors hover:text-white">How it works</a>
            <a href="#playground" className="transition-colors hover:text-white">Try the envelopes</a>
            <a href="#ask" className="transition-colors hover:text-white">Ask Fam</a>
            <a href="#faq" className="transition-colors hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-full px-4 py-2 text-sm font-medium text-text-light transition-colors hover:bg-white/10 hover:text-white">
              Sign in
            </Link>
            <Link to="/signup" className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-accent-light active:-translate-y-px">
              Start your plan
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero: typographic poster + transaction tape ───────────── */}
        <section className="relative overflow-hidden pt-32 sm:pt-40">
          <div
            ref={(el) => { orbRefs.current[0] = el }}
            aria-hidden
            className="lp-drift absolute -left-40 top-10 h-96 w-96 rounded-full bg-accent/15 blur-3xl will-change-transform"
          />
          <div
            ref={(el) => { orbRefs.current[1] = el }}
            aria-hidden
            className="absolute -right-32 top-64 h-[28rem] w-[28rem] rounded-full bg-cta/15 blur-3xl will-change-transform"
          />
          <div
            ref={(el) => { orbRefs.current[2] = el }}
            aria-hidden
            className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-success/10 blur-3xl will-change-transform"
          />
          <KineticChips />

          <div className="relative mx-auto max-w-5xl px-4 pb-16 text-center sm:px-6 sm:pb-20">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              Household finance for real families
            </p>
            <h1 className="font-landing mt-7 text-[clamp(2.7rem,7.5vw,5.4rem)] font-extrabold leading-[0.98] tracking-tight text-white">
              <span className="block">Your family&rsquo;s money,</span>
              <span className="block">
                all in one <span className="text-accent">calm place.</span>
              </span>
              <RotatingWord />
            </h1>
            <p className="mx-auto mt-7 max-w-xl text-base leading-relaxed text-text-light sm:text-lg">
              Income in, envelopes assigned, spending tracked, what&rsquo;s left decided together.
              FamFinance keeps the whole month in one calm place.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-accent px-7 py-3.5 text-sm font-semibold text-primary transition-all hover:bg-accent-light active:-translate-y-px"
              >
                Start your plan <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href="#playground"
                className="inline-flex items-center rounded-full border border-white/25 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Try the envelopes first
              </a>
            </div>
            <p className="mt-10 flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-text-light">
              Scroll, one month walks by
              <span className="lp-float inline-flex" style={{ '--lp-rot': '0deg' } as React.CSSProperties}>
                <ArrowDown className="h-4 w-4 text-accent" aria-hidden />
              </span>
            </p>
          </div>

          <TapeStrip />
        </section>

        {/* ── Marquee ──────────────────────────────────────────────────── */}
        <div className="overflow-hidden border-y border-white/10 bg-white/[0.03] py-4" aria-hidden>
          <div className="lp-marquee-track flex w-max items-center gap-8 pr-8">
            {[0, 1].map((copy) => (
              <span key={copy} className="flex items-center gap-8">
                {marqueeItems.concat(marqueeItems).map((item, i) => (
                  <span key={`${copy}-${i}`} className="flex items-center gap-8 whitespace-nowrap">
                    <span className="font-landing text-xl font-bold uppercase tracking-wide text-white/70">{item}</span>
                    <span className="h-2 w-2 rotate-45 bg-accent" />
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>

        {/* ── Problem: a wall of monthly receipts ────────────────────── */}
        <section className="border-b border-white/10">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
            <Reveal>
              <p className="font-landing max-w-3xl text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">
                Money doesn&rsquo;t disappear.{' '}
                <span className="text-accent">It just never got a plan.</span>
              </p>
            </Reveal>

            <div className="mt-14 grid gap-10 sm:grid-cols-3 sm:gap-6">
              {[
                {
                  rot: 'sm:-rotate-2',
                  head: 'PAYDAY · FRIDAY',
                  lines: ['Salary in ......... +₦450,000', 'Side income ....... +₦45,000', 'Feeling on top of it.'],
                },
                {
                  rot: 'sm:rotate-1 sm:translate-y-4',
                  head: 'TUESDAY · 11:48 AM',
                  lines: ['Groceries ......... −₦86,400', 'Transport ......... −₦32,000', '"Small-small" things ₦41,200'],
                },
                {
                  rot: 'sm:-rotate-1',
                  head: 'MONTH END',
                  lines: ['Balance panic.', 'Where did ₦159,600 go?', 'No plan. No answer.'],
                },
              ].map((r, i) => (
                <Reveal key={r.head} delay={i * 130}>
                  <article
                    className={`bg-surface px-6 pb-8 pt-6 text-primary shadow-2xl shadow-black/50 transition-transform duration-300 hover:rotate-0 ${r.rot}`}
                    style={{ clipPath: zigzagClip(16) }}
                  >
                    <p className="text-center text-[11px] font-bold uppercase tracking-[0.22em] text-primary/60">{r.head}</p>
                    <ul className="tabular-nums mt-4 space-y-2 border-t border-dashed border-primary/25 pt-4 text-[13px] leading-relaxed">
                      {r.lines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <div className="mt-5 flex h-8 items-stretch gap-[3px]" aria-hidden>
                      {[3, 1, 2, 1, 4, 1, 2, 3, 1, 2, 1, 3, 2, 1, 4, 2].map((w, j) => (
                        <span key={j} className="bg-primary/75" style={{ width: w }} />
                      ))}
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>

            <Reveal delay={120}>
              <p className="mt-12 max-w-2xl text-base leading-relaxed text-text-light sm:text-lg">
                FamFinance gives the month a job list first, so spending stops being a mystery you audit
                later. Planned against received, spent against funded, left against decided.
              </p>
            </Reveal>
            <Reveal delay={190}>
              <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm text-text-light">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-success" aria-hidden /> Private to your household
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> Partial income welcome
                </span>
                <span className="inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-success" aria-hidden /> Built for partners, not just planners
                </span>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── Month flow ───────────────────────────────────────────────── */}
        <section id="how" className="scroll-mt-24">
          <div className="mx-auto max-w-6xl px-4 pt-24 sm:px-6 sm:pt-32">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">The Fam way</p>
            <Reveal>
              <h2 className="font-landing mt-4 max-w-2xl text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
                Follow one month, <span className="text-accent">payday to what&rsquo;s left.</span>
              </h2>
            </Reveal>
            <Reveal delay={100}>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-text-light">
                Keep scrolling. The month walks sideways, the way money actually moves through a home.
              </p>
            </Reveal>
          </div>
          <MonthFlow />
        </section>

        {/* ── Playground: full-width envelope desk ───────────────────── */}
        <section id="playground" className="scroll-mt-24 border-t border-white/10 bg-white/[0.015]">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">Hands-on</p>
            <Reveal>
              <h2 className="font-landing mt-4 max-w-3xl text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
                Don&rsquo;t take our word for it. <span className="text-accent">Move the sliders.</span>
              </h2>
            </Reveal>
            <Reveal delay={100}>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-text-light">
                This is the heart of FamFinance: income gets jobs before it gets spent. Drag your month
                around and watch &ldquo;free to decide&rdquo; change.
              </p>
            </Reveal>
            <Reveal delay={150} className="mt-12">
              <EnvelopePlayground />
            </Reveal>
          </div>
        </section>

        {/* ── Household + counters ─────────────────────────────────────── */}
        <section className="border-t border-white/10">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32">
            <Reveal>
              <h2 className="font-landing max-w-2xl text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
                Two partners. One picture. <span className="text-accent">Clear roles.</span>
              </h2>
            </Reveal>
            <div className="mt-12 grid items-start gap-6 lg:grid-cols-2">
              <Reveal>
                <HouseholdRoles />
              </Reveal>
              <Reveal delay={120}>
                <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 sm:p-8">
                  <p className="text-sm leading-relaxed text-text-light">
                    Invite your partner by link. Editors record together; viewers follow the plan read-only.
                    Debts can be repaid in bits, savings point at real accounts, and extra cash takes seconds
                    to log with its source attached.
                  </p>
                  <p className="tabular-nums mt-5 text-sm text-text-light">
                    Example: <span className="font-semibold text-white">{ngn(50000)}</span> repaid today,{' '}
                    <span className="font-semibold text-white">{ngn(150000)}</span> to go. Still one calm number.
                  </p>
                </div>
              </Reveal>
            </div>
            <Reveal delay={140} className="mt-6">
              <Counters />
            </Reveal>
          </div>
        </section>

        {/* ── Ask Fam theatre ──────────────────────────────────────────── */}
        <section id="ask" className="scroll-mt-24 border-t border-white/10">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 sm:py-32 lg:grid-cols-2">
            <div>
              <Reveal>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-accent">
                  <Sparkles className="h-4 w-4" aria-hidden /> Ask Fam
                </p>
                <h2 className="font-landing mt-4 text-3xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl">
                  Ask in plain words. <span className="text-accent">Get figures back.</span>
                </h2>
              </Reveal>
              <Reveal delay={100}>
                <p className="mt-5 max-w-lg text-base leading-relaxed text-text-light">
                  Watch a conversation happen. In the app, Fam answers only from records your household saved,
                  shows its sources, and keeps facts separate from suggestions.
                </p>
              </Reveal>
              <Reveal delay={180}>
                <Link
                  to="/signup"
                  className="mt-8 inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-semibold text-primary transition-colors hover:bg-accent-light active:-translate-y-px"
                >
                  Start your plan <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Reveal>
            </div>
            <Reveal delay={120}>
              <ChatTheatre />
            </Reveal>
          </div>
        </section>

        {/* ── FAQ ──────────────────────────────────────────────────────── */}
        <section id="faq" className="scroll-mt-24 border-t border-white/10">
          <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6 sm:py-32">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-accent">Good questions</p>
            <Reveal>
              <h2 className="font-landing mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">Straight answers</h2>
            </Reveal>
            <div className="mt-10 space-y-3">
              {FAQS.map((f, i) => (
                <Reveal key={f.q} delay={i * 60}>
                  <details className="group rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-white [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <ChevronDown className="h-4 w-4 shrink-0 text-accent transition-transform duration-300 group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-text-light">{f.a}</p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── Final CTA ────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden border-t border-white/10">
          <div aria-hidden className="lp-spin-slow absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-accent/25" />
          <div className="relative mx-auto max-w-6xl px-4 py-24 text-center sm:px-6 sm:py-36">
            <Reveal>
              <h2 className="font-landing mx-auto max-w-3xl text-4xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl">
                Give this month&rsquo;s money <span className="text-accent">a job.</span>
              </h2>
            </Reveal>
            <Reveal delay={110}>
              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-text-light sm:text-lg">
                Start with one envelope plan. If it feels right, come back for the next month.
              </p>
            </Reveal>
            <Reveal delay={190}>
              <div className="mt-9 flex flex-wrap justify-center gap-3">
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 rounded-full bg-accent px-7 py-3.5 text-sm font-semibold text-primary transition-colors hover:bg-accent-light active:-translate-y-px"
                >
                  Start your plan <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-full border border-white/25 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  Sign in
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <Wordmark size="md" tone="dark" style={{ fontFamily: LANDING_FONT }} />
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-light" aria-label="Footer">
              <a href="#how" className="transition-colors hover:text-white">How it works</a>
              <a href="#playground" className="transition-colors hover:text-white">Try the envelopes</a>
              <a href="#ask" className="transition-colors hover:text-white">Ask Fam</a>
              <a href="#faq" className="transition-colors hover:text-white">FAQ</a>
            </nav>
          </div>
          <p className="mt-8 max-w-2xl text-xs leading-relaxed text-text-light">
            FamFinance is a personal finance tracking tool, not financial advice. Figures you see are from
            records you keep; envelopes plan, they do not move balances on their own.
          </p>
          <p className="mt-3 text-xs text-text-light">Household finance, made simple.</p>
        </div>
      </footer>
    </div>
  )
}
