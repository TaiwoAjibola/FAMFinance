import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  Calendar,
  ChevronDown,
  HandCoins,
  PiggyBank,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { JoeyMascot } from '@/components/ui/JoeyMascot'

const STEPS = [
  {
    icon: ArrowDownCircle,
    step: '01',
    title: 'Money in',
    text: 'You name what is expected — salary, side income, support — and record what actually arrives. Partial payments are welcome.',
  },
  {
    icon: ShieldCheck,
    step: '02',
    title: 'Give it a job',
    text: 'Income gets split into envelopes: spending, savings, debt, obligations, buffer — or your own buckets. Every naira gets a job.',
  },
  {
    icon: ArrowUpCircle,
    step: '03',
    title: 'Money out',
    text: 'Expenses and transfers are logged against funded envelopes, so nothing is spent twice and nothing is hidden.',
  },
  {
    icon: PiggyBank,
    step: '04',
    title: "What's left",
    text: 'The leftover is visible. You decide what to do with it — save it, spend it, move it, or plan for it.',
  },
]

const FEATURES = [
  {
    icon: ArrowDownCircle,
    title: 'Income',
    text: 'Plan expected income and record exactly what arrives — partial payments included.',
  },
  {
    icon: ArrowUpCircle,
    title: 'Expenses & transfers',
    text: 'Log every expense and move money between accounts without double-counting.',
  },
  {
    icon: Calendar,
    title: 'Budgets & plans',
    text: 'Set a monthly budget, track spending against it, and plan ahead for bigger costs.',
  },
  {
    icon: HandCoins,
    title: 'Debts',
    text: 'Track money you owe, record repayments in part or in full, and see what is left.',
  },
  {
    icon: PiggyBank,
    title: 'Savings',
    text: 'Save toward goals with a real destination account so every naira is accounted for.',
  },
  {
    icon: Users,
    title: 'Shared household',
    text: 'Invite your spouse by link. Editors can record, viewers can follow along.',
  },
  {
    icon: ArrowDownCircle,
    title: 'Extra cash, easily',
    text: 'Record that side hustle, bonus, or refund with a source — just as easy as an expense.',
  },
  {
    icon: Sparkles,
    title: 'Ask Fam',
    text: 'A friendly floating assistant that answers from the figures your household actually recorded.',
  },
]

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
    q: 'Is my household’s data private?',
    a: 'Everything is scoped to your household. Members share the picture, not the keys: editors record, viewers follow along, and access stays within the household you created.',
  },
  {
    q: 'What does Ask Fam actually do?',
    a: 'Ask Fam answers from the figures your household has recorded — where money went, what is left, what needs attention. It is a friendly layer on top of your ledger, not a financial advisor.',
  },
]

/**
 * Joey walks across the foot of the viewport as the reader scrolls: his
 * position follows scroll progress (rAF-lerped via ref, never re-renders),
 * and he switches to the walking bob while the page is moving, then settles
 * back to idle when it stops.
 */
function JoeyScrollWalker() {
  const innerRef = useRef<HTMLDivElement>(null)
  const walkingRef = useRef(false)
  const visibleRef = useRef(false)
  const [walking, setWalking] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let raf = 0
    let stopTimer: number | null = null
    let lastY = window.scrollY
    let lastT = performance.now()
    let currentX = 16
    let targetX = 16

    const compute = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      const travel = Math.max(0, window.innerWidth - 170)
      targetX = 16 + progress * travel
    }
    const loop = () => {
      currentX += (targetX - currentX) * 0.12
      if (innerRef.current) {
        innerRef.current.style.transform = `translateX(${currentX.toFixed(1)}px)`
      }
      raf = requestAnimationFrame(loop)
    }
    const onScroll = () => {
      const now = performance.now()
      const velocity = Math.abs(window.scrollY - lastY) / Math.max(1, now - lastT)
      lastY = window.scrollY
      lastT = now
      compute()
      // Stay hidden while the hero Joey is on screen, then fade in.
      const shouldShow = window.scrollY > window.innerHeight * 0.55
      if (shouldShow !== visibleRef.current) {
        visibleRef.current = shouldShow
        setVisible(shouldShow)
      }
      if (velocity > 0.08 && !walkingRef.current) {
        walkingRef.current = true
        setWalking(true)
      }
      if (stopTimer !== null) window.clearTimeout(stopTimer)
      stopTimer = window.setTimeout(() => {
        walkingRef.current = false
        setWalking(false)
      }, 450)
    }

    compute()
    raf = requestAnimationFrame(loop)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', compute)
    return () => {
      cancelAnimationFrame(raf)
      if (stopTimer !== null) window.clearTimeout(stopTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', compute)
    }
  }, [])

  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-x-0 bottom-1 z-40 hidden h-[106px] transition-opacity duration-500 md:block ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div ref={innerRef} className="absolute bottom-0 left-0 will-change-transform">
        <JoeyMascot state={walking ? 'walk' : 'idle'} size={96} decorative tilt={false} coins={false} />
        <div className="joey-walker-shadow mx-auto -mt-2 h-3 w-16 rounded-full" />
      </div>
    </div>
  )
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-primary text-white">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-6 sm:px-6 sm:pt-10">
        {/* Header */}
        <header className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/20">
              <Wallet className="h-5 w-5 text-accent" />
            </span>
            <span className="text-lg font-bold">FamFinance</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-text-light md:flex">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#mascot" className="hover:text-white">Meet Joey</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-text-light hover:bg-white/10 transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-primary hover:bg-accent-light transition-colors"
            >
              Create account
            </Link>
          </div>
        </header>

        {/* Hero */}
        <section className="mt-16 grid items-center gap-12 sm:mt-24 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Private · Simple · Family</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight text-white sm:text-6xl">
              Your household's money, <span className="italic text-accent">clearly in view.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-text-light sm:text-lg">
              FamFinance turns your family's cash into a plan you can actually follow: money in,
              give it a job, money out, what's left. No spreadsheets, no guilt trips, just the four
              moves that make a household budget feel human.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-primary hover:bg-accent-light transition-colors"
              >
                Start your family's plan
              </Link>
              <a
                href="#how"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-medium text-white hover:bg-white/10 transition-colors"
              >
                See how it works
              </a>
            </div>
            <p className="mt-6 text-xs text-text-light">
              <span className="inline-flex items-center gap-1.5"><Smartphone className="h-3.5 w-3.5" /> Installable as an app</span>
              {' · '}
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Private to your household</span>
            </p>
          </div>

          <div className="relative mx-auto flex w-full max-w-md justify-center">
            <div className="absolute inset-0 rounded-full bg-accent/15 blur-3xl" aria-hidden />
            <JoeyMascot state="wave" size={300} decorative eager />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mt-24 scroll-mt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">The Fam way</p>
          <h2 className="mt-3 text-2xl font-bold text-white sm:text-4xl">Four moves. One household. Zero mystery money.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-light sm:text-base">
            The whole product follows one spine. Every screen is just a stage on it.
          </p>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.step} className="rounded-xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-widest text-accent">{s.step}</span>
                  <s.icon className="h-5 w-5 text-text-light" />
                </div>
                <h3 className="mt-3 text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-light">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="mt-24 scroll-mt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Inside the app</p>
          <h2 className="mt-3 text-2xl font-bold text-white sm:text-4xl">Everything your household tracks</h2>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15">
                  <f.icon className="h-5 w-5 text-accent" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-text-light">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Mascot */}
        <section id="mascot" className="mt-24 scroll-mt-24">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-8 sm:p-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Meet Joey</p>
            <h2 className="mt-3 text-2xl font-bold text-white sm:text-4xl">Your money has a friend.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-text-light sm:text-lg">
              Joey is the kangaroo who keeps the story of your household's money straight — walking
              you through the plan, pocketing every coin that comes in, celebrating every win.
              Scroll down and watch him hop along.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <JoeyMascot state="celebrate" size={170} decorative />
              <div>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-primary hover:bg-accent-light transition-colors"
                >
                  Meet your Joey <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-3 text-xs text-text-light">
                  Nine poses. One very organised pouch. Zero spreadsheets.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mt-24 scroll-mt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Good questions</p>
          <h2 className="mt-3 text-2xl font-bold text-white sm:text-4xl">FamFinance, explained</h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((f) => (
              <details key={f.q} className="group rounded-xl border border-white/10 bg-white/5 p-5">
                <summary className="cursor-pointer list-none text-base font-semibold text-white">
                  {f.q}
                  <ChevronDown className="ml-3 inline h-4 w-4 text-accent transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-text-light">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mt-24">
          <div className="rounded-2xl bg-accent/10 p-8 text-center sm:p-14">
            <h2 className="text-2xl font-bold text-white sm:text-4xl">Give your family's money a job.</h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-text-light sm:text-lg">
              Start with an envelope plan this month. If it feels right, come back for the next one.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/signup"
                className="rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-primary hover:bg-accent-light transition-colors"
              >
                Start your family's plan
              </Link>
              <Link
                to="/login"
                className="rounded-lg border border-white/20 px-6 py-3 text-sm font-medium text-white hover:bg-white/10 transition-colors"
              >
                I already have an account
              </Link>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-20 border-t border-white/10 pt-8 text-center text-xs text-text-light">
          <p>FamFinance — household finance, made simple.</p>
          <p className="mt-2 max-w-2xl">
            FamFinance is a personal finance tracking tool, not financial advice. Figures you see are
            from records you keep; envelopes plan, they do not move balances on their own.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-4">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#mascot" className="hover:text-white">Meet Joey</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </div>
        </footer>
      </div>
      <JoeyScrollWalker />
    </div>
  )
}
