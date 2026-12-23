import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { ngn } from './shared'

interface EnvelopeState {
  key: string
  label: string
  pct: number
  bar: string
}

const DEFAULTS: EnvelopeState[] = [
  { key: 'spending', label: 'Spending', pct: 40, bar: 'bg-cta-light' },
  { key: 'savings', label: 'Savings', pct: 20, bar: 'bg-success-light' },
  { key: 'debt', label: 'Debt', pct: 15, bar: 'bg-accent' },
  { key: 'obligations', label: 'Obligations', pct: 15, bar: 'bg-text-light' },
  { key: 'buffer', label: 'Buffer', pct: 10, bar: 'bg-text-light' },
]

const PRESETS: { name: string; pcts: Record<string, number> }[] = [
  { name: 'Balanced home', pcts: { spending: 40, savings: 20, debt: 15, obligations: 15, buffer: 10 } },
  { name: 'Debt first', pcts: { spending: 35, savings: 10, debt: 35, obligations: 15, buffer: 5 } },
  { name: 'Save more', pcts: { spending: 35, savings: 35, debt: 10, obligations: 15, buffer: 5 } },
]

/**
 * Envelope playground, structured as an open mixing desk rather than a
 * card: oversized income readout, sliders laid out as full-width envelope
 * rows, and a divided stat strip along the bottom. Deliberately unlike the
 * hero (which is now a typographic poster + transaction tape) — no shared
 * panel chrome, no mirrored split layout.
 */
export function EnvelopePlayground() {
  const [income, setIncome] = useState(500000)
  const [envelopes, setEnvelopes] = useState<EnvelopeState[]>(DEFAULTS)
  const [spent, setSpent] = useState(120000)

  const setPct = (key: string, pct: number) =>
    setEnvelopes((cur) => cur.map((e) => (e.key === key ? { ...e, pct } : e)))

  const applyPreset = (pcts: Record<string, number>) =>
    setEnvelopes((cur) => cur.map((e) => ({ ...e, pct: pcts[e.key] ?? e.pct })))

  const reset = () => {
    setIncome(500000)
    setEnvelopes(DEFAULTS)
    setSpent(120000)
  }

  const totalPct = envelopes.reduce((s, e) => s + e.pct, 0)
  const unassigned = income - envelopes.reduce((s, e) => s + (income * e.pct) / 100, 0)
  const spendingAlloc = (income * (envelopes.find((e) => e.key === 'spending')?.pct ?? 0)) / 100
  const committed = envelopes
    .filter((e) => e.key !== 'spending')
    .reduce((s, e) => s + (income * e.pct) / 100, 0)
  const free = income - spent - committed
  const spentClamped = Math.min(spent, Math.max(spendingAlloc, 0))

  return (
    <div>
      {/* Income readout + presets */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-8">
        <div className="min-w-[16rem] flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Money in this month</p>
          <p className="tabular-nums font-landing mt-1 text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
            {ngn(income)}
          </p>
          <input
            type="range"
            min={100000}
            max={1500000}
            step={10000}
            value={income}
            onChange={(e) => setIncome(Number(e.target.value))}
            className="mt-4 w-full max-w-xl accent-amber-400 cursor-pointer"
            aria-label="Monthly income in naira"
          />
          <div className="tabular-nums mt-1 flex max-w-xl justify-between text-[11px] text-text-light">
            <span>{ngn(100000)}</span>
            <span>{ngn(1500000)}</span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="flex flex-wrap gap-2" aria-label="Plan presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => applyPreset(preset.pcts)}
                className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-text-light transition-colors hover:border-accent/60 hover:text-white cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-text-light transition-colors hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset the month
          </button>
        </div>
      </div>

      {/* Envelope rows */}
      <ul className="grid gap-x-14 gap-y-7 py-9 md:grid-cols-2">
        {envelopes.map((env) => {
          const amount = Math.round((income * env.pct) / 100)
          return (
            <li key={env.key}>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={`lp-env-${env.key}`} className="text-sm font-semibold text-white">
                  {env.label}
                </label>
                <span className="text-sm">
                  <span className="tabular-nums font-landing text-lg font-bold text-white">{env.pct}%</span>
                  <span className="tabular-nums text-text-light"> · {ngn(amount)}</span>
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
                <div
                  className={`h-full w-full origin-left rounded-full ${env.bar} transition-transform duration-500 [transition-timing-function:cubic-bezier(0.34,1.25,0.64,1)]`}
                  style={{ transform: `scaleX(${Math.min(1, env.pct / 100)})` }}
                />
              </div>
              <input
                id={`lp-env-${env.key}`}
                type="range"
                min={0}
                max={70}
                step={5}
                value={env.pct}
                onChange={(e) => setPct(env.key, Number(e.target.value))}
                className="mt-2 w-full accent-amber-400 cursor-pointer"
                aria-label={`${env.label} share of income`}
              />
            </li>
          )
        })}

        {/* Spent so far */}
        <li>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="lp-spent" className="text-sm font-semibold text-white">
              Already spent from Spending
            </label>
            <span className="tabular-nums text-sm text-text-light">−{ngn(spentClamped)}</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <div
              className="h-full w-full origin-left rounded-full bg-danger-light/80 transition-transform duration-500 [transition-timing-function:cubic-bezier(0.34,1.25,0.64,1)]"
              style={{ transform: `scaleX(${spendingAlloc > 0 ? Math.min(1, spentClamped / spendingAlloc) : 0})` }}
            />
          </div>
          <input
            id="lp-spent"
            type="range"
            min={0}
            max={Math.max(spendingAlloc, 0)}
            step={5000}
            value={spentClamped}
            disabled={spendingAlloc <= 0}
            onChange={(e) => setSpent(Number(e.target.value))}
            className="mt-2 w-full accent-amber-400 cursor-pointer disabled:opacity-40"
            aria-label="Amount already spent"
          />
        </li>
      </ul>

      {/* Divided stat strip */}
      <div className="grid gap-6 border-t border-white/10 pt-8 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-white/10">
        <div className="sm:pr-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-light">Plan total</p>
          <p className="tabular-nums font-landing mt-1.5 text-4xl font-extrabold text-white">{totalPct}%</p>
          <p className="mt-1 text-xs text-text-light">of this month&rsquo;s income</p>
        </div>
        <div className="sm:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-light">Unassigned</p>
          <p className={`tabular-nums font-landing mt-1.5 text-4xl font-extrabold ${unassigned < 0 ? 'text-danger-light' : 'text-white'}`}>
            {ngn(Math.abs(unassigned))}
          </p>
          <p className="mt-1 text-xs text-text-light">
            {unassigned < 0
              ? 'The plan promises more than the month holds'
              : totalPct === 100
                ? 'Every naira has a job'
                : 'Still waiting for a job'}
          </p>
        </div>
        <div className="sm:pl-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Free to decide</p>
          <p className="tabular-nums font-landing mt-1.5 text-4xl font-extrabold text-accent">{ngn(Math.max(free, 0))}</p>
          <p className="mt-1 text-xs text-text-light">After spending and committed envelopes</p>
        </div>
      </div>
    </div>
  )
}
