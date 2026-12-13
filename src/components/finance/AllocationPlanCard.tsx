import { useEffect, useState } from 'react'
import {
  CircleAlert,
  HandCoins,
  Loader2,
  Pencil,
  PiggyBank,
  Plus,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { formatCurrency, previousMonth } from '@/lib/utils'
import {
  ALLOCATION_KIND_LABELS,
  ALLOCATION_KINDS,
  ALLOCATION_TEMPLATES,
  allocationAmount,
  allocationTotal,
  linesToDraft,
  loadAllocationPlan,
  saveAllocationPlan,
  templateToDraft,
  type AllocationDraftLine,
  type AllocationTemplate,
} from '@/lib/allocation'
import type { AllocationKind, AllocationLine } from '@/types'
import { Modal } from '@/components/ui/Modal'
import { Mascot } from '@/components/ui/Mascot'
import { useMascot } from '@/contexts/JoeyContext'

const KIND_ICONS: Record<AllocationKind, LucideIcon> = {
  spending: Wallet,
  savings: PiggyBank,
  debt: HandCoins,
  obligations: Users,
  buffer: Shield,
  custom: Tag,
}

const KIND_TONES: Record<AllocationKind, string> = {
  spending: 'bg-cta/10 text-cta',
  savings: 'bg-success/10 text-success',
  debt: 'bg-warning/10 text-warning',
  obligations: 'bg-accent/15 text-accent',
  buffer: 'bg-primary/10 text-primary',
  custom: 'bg-surface-alt text-text-muted',
}

interface AllocationPlanCardProps {
  householdId: string
  month: string
  /** Money already received this month. Drives the funded amounts. */
  receivedIncome: number
  /** Money still expected this month. Included in the plan total. */
  expectedIncome: number
  onChanged?: () => void
  /** Hides the mascot when the card is used in a dense layout. */
  compact?: boolean
  /** Do not render anything until a plan exists. */
  hideWhenEmpty?: boolean
}

export function AllocationPlanCard({
  householdId,
  month,
  receivedIncome,
  expectedIncome,
  onChanged,
  compact = false,
  hideWhenEmpty = false,
}: AllocationPlanCardProps) {
  const { trigger: joeyTrigger } = useMascot()
  const [lines, setLines] = useState<AllocationLine[]>([])
  const [loading, setLoading] = useState(true)
  const [editorOpen, setEditorOpen] = useState(false)
  const [draft, setDraft] = useState<AllocationDraftLine[]>([])
  const [previousLines, setPreviousLines] = useState<AllocationLine[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)

  const totalAvailable = receivedIncome + expectedIncome
  const totalPercent = allocationTotal(lines)
  const unallocatedPercent = Math.max(0, Math.round((100 - totalPercent) * 100) / 100)
  const unallocatedAmount = allocationAmount(unallocatedPercent, totalAvailable)
  const partiallyFunded = receivedIncome > 0 && receivedIncome < totalAvailable

  const load = async () => {
    setLoading(true)
    const result = await loadAllocationPlan(householdId, month)
    setLines(result.lines)
    setLoading(false)
  }

  useEffect(() => {
    if (householdId) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId, month])

  useEffect(() => {
    if (!justSaved) return
    const timer = window.setTimeout(() => setJustSaved(false), 2800)
    return () => window.clearTimeout(timer)
  }, [justSaved])

  const openEditor = async () => {
    setDraft(linesToDraft(lines))
    setError(null)
    setEditorOpen(true)

    // A standing plan is the common case, so offer last month's setup as a
    // one-click starting point instead of making people re-enter percentages.
    if (lines.length === 0) {
      const previous = await loadAllocationPlan(householdId, previousMonth(month))
      setPreviousLines(previous.lines)
    } else {
      setPreviousLines([])
    }
  }

  const applyTemplate = (template: AllocationTemplate) => {
    setDraft(templateToDraft(template))
    setError(null)
  }

  const updateDraft = (index: number, patch: Partial<AllocationDraftLine>) => {
    setDraft((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const removeDraft = (index: number) => {
    setDraft((current) => current.filter((_, i) => i !== index))
  }

  const addDraft = () => {
    setDraft((current) => [...current, { name: '', kind: 'custom', percent: 0 }])
  }

  const draftTotal = allocationTotal(draft)
  const draftOver = draftTotal > 100

  const handleSave = async () => {
    if (draftOver) return
    setSaving(true)
    setError(null)
    const result = await saveAllocationPlan(householdId, month, draft)
    setSaving(false)

    if (result.error) {
      setError(result.error)
      return
    }

    setLines(result.lines)
    setEditorOpen(false)
    setJustSaved(true)
    joeyTrigger('budget')
    onChanged?.()
  }

  if (hideWhenEmpty && !loading && lines.length === 0) return null

  return (
    <>
      <section className="card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {!compact && (
              <Mascot pose="presenting" size={64} decorative className="-mt-3 hidden shrink-0 sm:block" />
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text">Where your money goes</h2>
              <p className="text-sm text-text-muted">
                Give each naira a job before it reaches your spending.
              </p>
            </div>
          </div>
          <button type="button" onClick={openEditor} className="btn-secondary shrink-0">
            {lines.length > 0 ? <Pencil className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            {lines.length > 0 ? 'Edit plan' : 'Set up plan'}
          </button>
        </div>

        {justSaved && lines.length > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-success/20 bg-success/5 px-3 py-2">
            <Mascot pose="thumbs-up" size={34} decorative motion="celebrate" />
            <p className="text-xs font-medium text-success">
              Plan saved. Every naira has a job.
            </p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-cta" />
          </div>
        ) : lines.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-xl bg-surface-alt px-4 py-6 text-center">
            <Mascot pose="presenting" size={96} decorative motion="enter" />
            <p className="text-sm font-medium text-text">No plan for this month yet</p>
            <p className="max-w-sm text-xs text-text-muted">
              Start with a template like 50/30/20, or build your own buckets. It takes less than a minute.
            </p>
            <button type="button" onClick={openEditor} className="btn-primary mt-1">
              <Sparkles className="h-4 w-4" />
              Set up my plan
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs text-text-muted">
                Based on <span className="font-medium tabular-nums text-text">{formatCurrency(totalAvailable)}</span> available
                this month
              </p>
              <p className="shrink-0 text-xs tabular-nums text-text-muted">
                {formatCurrency(receivedIncome)} received
                {expectedIncome > 0 ? ` · ${formatCurrency(expectedIncome)} expected` : ''}
              </p>
            </div>

            <div className="space-y-2">
              {lines.map((line) => {
                const Icon = KIND_ICONS[line.kind]
                const amount = allocationAmount(line.percent, totalAvailable)
                const funded = allocationAmount(line.percent, receivedIncome)
                return (
                  <div
                    key={line.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${KIND_TONES[line.kind]}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-text">{line.name}</p>
                        <p className="truncate text-xs tabular-nums text-text-muted">
                          {ALLOCATION_KIND_LABELS[line.kind]}
                          {partiallyFunded ? ` · ${formatCurrency(funded)} funded so far` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-text">{formatCurrency(amount)}</p>
                      <p className="text-xs text-text-muted">{Math.round(line.percent)}%</p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-alt px-3 py-2 text-xs">
              <span className="text-text-muted">
                {unallocatedPercent > 0
                  ? `${unallocatedPercent}% still unallocated`
                  : 'Every percent has a job'}
              </span>
              <span className="font-medium tabular-nums text-text">
                {unallocatedPercent > 0 ? formatCurrency(unallocatedAmount) : '—'}
              </span>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={editorOpen}
        title="Give your money a job"
        description="Set how each month's income is split. You can change this any time."
        onClose={() => setEditorOpen(false)}
        size="lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <p className={`text-xs ${draftOver ? 'text-danger' : 'text-text-muted'}`}>
              {draftTotal}% allocated
              {draftOver
                ? ' — go back to 100% or less'
                : draftTotal < 100
                  ? ` · ${Math.round((100 - draftTotal) * 100) / 100}% unallocated`
                  : ' · fully allocated'}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <button type="button" onClick={() => setEditorOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || draftOver}
                className="btn-primary"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? 'Saving…' : 'Save plan'}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {previousLines.length > 0 && (
            <button
              type="button"
              onClick={() => setDraft(linesToDraft(previousLines))}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-cta/30 bg-cta/5 px-3 py-2.5 text-left transition-colors hover:bg-cta/10 cursor-pointer"
            >
              <span>
                <span className="block text-sm font-medium text-text">Use last month's plan</span>
                <span className="block text-xs text-text-muted">
                  {previousLines.length} bucket{previousLines.length === 1 ? '' : 's'} · you can still change it
                </span>
              </span>
              <Sparkles className="h-4 w-4 shrink-0 text-cta" />
            </button>
          )}

          <div>
            <p className="label">Start from a template</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALLOCATION_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className="rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-cta hover:bg-cta/5 cursor-pointer"
                >
                  <p className="text-sm font-medium text-text">{template.name}</p>
                  <p className="mt-0.5 text-xs text-text-muted">{template.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="label mb-0">Your buckets</p>
              <button
                type="button"
                onClick={addDraft}
                className="inline-flex items-center gap-1 text-xs font-medium text-cta hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add bucket
              </button>
            </div>

            {draft.length === 0 ? (
              <p className="mt-2 rounded-lg bg-surface-alt px-3 py-4 text-center text-xs text-text-muted">
                Pick a template above or add your first bucket.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {draft.map((line, index) => (
                  <div key={index} className="rounded-xl border border-border p-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={line.name}
                        onChange={(e) => updateDraft(index, { name: e.target.value })}
                        className="input-field flex-1"
                        placeholder={ALLOCATION_KIND_LABELS[line.kind]}
                        aria-label={`Bucket ${index + 1} name`}
                      />
                      <button
                        type="button"
                        onClick={() => removeDraft(index)}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-danger/10 hover:text-danger cursor-pointer"
                        aria-label={`Remove ${line.name || 'bucket'}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <select
                        value={line.kind}
                        onChange={(e) => updateDraft(index, { kind: e.target.value as AllocationKind })}
                        className="input-field flex-1"
                        aria-label={`Bucket ${index + 1} type`}
                      >
                        {ALLOCATION_KINDS.map((kind) => (
                          <option key={kind} value={kind}>
                            {ALLOCATION_KIND_LABELS[kind]}
                          </option>
                        ))}
                      </select>
                      <div className="relative w-24 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={line.percent}
                          onChange={(e) => updateDraft(index, { percent: Number(e.target.value) })}
                          className="input-field pr-7 text-right tabular-nums"
                          aria-label={`Bucket ${index + 1} percent`}
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text-muted">
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg bg-surface-alt px-3 py-2.5 text-xs tabular-nums text-text-muted">
            Amounts use this month's income: {formatCurrency(receivedIncome)} received
            {expectedIncome > 0 ? ` + ${formatCurrency(expectedIncome)} expected` : ''} ={' '}
            <span className="font-medium text-text">{formatCurrency(totalAvailable)}</span>. Money is only
            earmarked — your account balances do not change.
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger/10 p-3 text-sm text-danger">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
