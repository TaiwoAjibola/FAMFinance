import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { HandCoins, Loader2, PiggyBank, Wallet } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { loadEnvelopeSummary, type EnvelopeSummary } from '@/lib/allocation'
import type { AllocationKind } from '@/types'

interface EnvelopeNoteProps {
  householdId: string
  month: string
  kind: Extract<AllocationKind, 'savings' | 'debt' | 'spending'>
  noun: string
}

/**
 * Small read-only line that connects a page to the month's allocation plan.
 * It never moves money — it only shows what has been earmarked.
 */
export function EnvelopeNote({ householdId, month, kind, noun }: EnvelopeNoteProps) {
  const [summary, setSummary] = useState<EnvelopeSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    loadEnvelopeSummary(householdId, month, kind).then((result) => {
      if (cancelled) return
      setSummary(result)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [householdId, month, kind])

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-xs text-text-muted">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking this month's plan…
      </div>
    )
  }

  if (!summary || summary.percent <= 0) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-surface px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-text-muted">
          No {noun} envelope set for this month yet.
        </p>
        <Link to="/income" className="text-xs font-medium text-cta hover:underline">
          Set one up
        </Link>
      </div>
    )
  }

  const Icon = kind === 'savings' ? PiggyBank : kind === 'debt' ? HandCoins : Wallet
  const tone =
    kind === 'savings'
      ? 'bg-success/10 text-success'
      : kind === 'debt'
        ? 'bg-warning/10 text-warning'
        : 'bg-cta/10 text-cta'

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-medium tabular-nums text-text">
            {formatCurrency(summary.planned)} set aside for {noun} this month
          </p>
          <p className="text-xs text-text-muted">
            {Math.round(summary.percent)}% of {formatCurrency(summary.income)} planned income
            {summary.received > 0 ? ` · ${formatCurrency(summary.funded)} funded so far` : ''}
          </p>
        </div>
      </div>
      <Link to="/income" className="text-xs font-medium text-cta hover:underline sm:shrink-0">
        Edit plan
      </Link>
    </div>
  )
}
