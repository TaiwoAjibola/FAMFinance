import { supabase } from '@/lib/supabase'
import type { AllocationKind, AllocationLine, AllocationPlan } from '@/types'

export interface AllocationTemplate {
  id: string
  name: string
  description: string
  lines: Array<{ name: string; kind: AllocationKind; percent: number }>
}

/** Plain-language starting points. Every line can be renamed or re-weighted. */
export const ALLOCATION_TEMPLATES: AllocationTemplate[] = [
  {
    id: 'fifty-thirty-twenty',
    name: '50 / 30 / 20',
    description: 'Half to needs, a third to wants, a fifth to savings.',
    lines: [
      { name: 'Needs', kind: 'spending', percent: 50 },
      { name: 'Wants', kind: 'custom', percent: 30 },
      { name: 'Savings', kind: 'savings', percent: 20 },
    ],
  },
  {
    id: 'standard-household',
    name: 'Standard household',
    description: 'Covers spending, savings, debt, family support and a small buffer.',
    lines: [
      { name: 'Spending', kind: 'spending', percent: 55 },
      { name: 'Savings', kind: 'savings', percent: 15 },
      { name: 'Debt', kind: 'debt', percent: 15 },
      { name: 'Family & obligations', kind: 'obligations', percent: 10 },
      { name: 'Buffer', kind: 'buffer', percent: 5 },
    ],
  },
  {
    id: 'debt-first',
    name: 'Debt first',
    description: 'Clear what you owe faster while still saving something.',
    lines: [
      { name: 'Spending', kind: 'spending', percent: 55 },
      { name: 'Debt', kind: 'debt', percent: 25 },
      { name: 'Savings', kind: 'savings', percent: 15 },
      { name: 'Buffer', kind: 'buffer', percent: 5 },
    ],
  },
  {
    id: 'simple',
    name: 'Simple',
    description: 'Three buckets only — easy to keep up with.',
    lines: [
      { name: 'Spending', kind: 'spending', percent: 70 },
      { name: 'Savings', kind: 'savings', percent: 20 },
      { name: 'Buffer', kind: 'buffer', percent: 10 },
    ],
  },
]

export const ALLOCATION_KIND_LABELS: Record<AllocationKind, string> = {
  spending: 'Spending',
  savings: 'Savings',
  debt: 'Debt',
  obligations: 'Obligations',
  buffer: 'Buffer',
  custom: 'Custom',
}

export const ALLOCATION_KINDS: AllocationKind[] = [
  'spending',
  'savings',
  'debt',
  'obligations',
  'buffer',
  'custom',
]

export interface AllocationDraftLine {
  /** Present when the line already exists in the database. */
  id?: string
  name: string
  kind: AllocationKind
  percent: number
}

export interface AllocationPlanWithLines {
  plan: AllocationPlan | null
  lines: AllocationLine[]
}

/** Loads the plan for one household-month. Returns an empty plan when none exists. */
export async function loadAllocationPlan(
  householdId: string,
  month: string
): Promise<AllocationPlanWithLines> {
  const { data: plan, error } = await supabase
    .from('allocation_plans')
    .select('*')
    .eq('household_id', householdId)
    .eq('month', month)
    .maybeSingle()

  if (error || !plan) return { plan: null, lines: [] }

  const { data: lines } = await supabase
    .from('allocation_lines')
    .select('*')
    .eq('plan_id', plan.id)
    .order('sort_order', { ascending: true })

  return { plan: plan as AllocationPlan, lines: (lines as AllocationLine[]) || [] }
}

/**
 * Replaces the whole plan for a month. Kept as a small, single-purpose write so
 * the editor can stay a simple draft until the person presses Save.
 */
export async function saveAllocationPlan(
  householdId: string,
  month: string,
  lines: AllocationDraftLine[]
): Promise<{ plan: AllocationPlan | null; lines: AllocationLine[]; error: string | null }> {
  // Drop empty buckets: a 0% line carries no plan information and would only
  // clutter next month's view.
  const clean = lines
    .map((line, index) => ({
      name: line.name.trim() || ALLOCATION_KIND_LABELS[line.kind],
      kind: line.kind,
      percent: Math.max(0, Math.min(100, Number(line.percent) || 0)),
      sort_order: index,
    }))
    .filter((line) => line.percent > 0)

  const { data: plan, error: planError } = await supabase
    .from('allocation_plans')
    .upsert(
      { household_id: householdId, month, name: 'Monthly plan', updated_at: new Date().toISOString() },
      { onConflict: 'household_id,month' }
    )
    .select('*')
    .single()

  if (planError || !plan) {
    return { plan: null, lines: [], error: planError?.message || 'Could not save the plan.' }
  }

  const { error: clearError } = await supabase
    .from('allocation_lines')
    .delete()
    .eq('plan_id', plan.id)

  if (clearError) {
    return { plan: plan as AllocationPlan, lines: [], error: clearError.message }
  }

  if (clean.length === 0) {
    return { plan: plan as AllocationPlan, lines: [], error: null }
  }

  const { data: savedLines, error: insertError } = await supabase
    .from('allocation_lines')
    .insert(
      clean.map((line) => ({
        plan_id: plan.id,
        household_id: householdId,
        name: line.name,
        kind: line.kind,
        percent: line.percent,
        sort_order: line.sort_order,
      }))
    )
    .select('*')
    .order('sort_order', { ascending: true })

  if (insertError) {
    return { plan: plan as AllocationPlan, lines: [], error: insertError.message }
  }

  return {
    plan: plan as AllocationPlan,
    lines: (savedLines as AllocationLine[]) || [],
    error: null,
  }
}

export function allocationTotal(lines: Array<{ percent: number }>): number {
  return Math.round(lines.reduce((sum, line) => sum + (Number(line.percent) || 0), 0) * 100) / 100
}

export function allocationAmount(percent: number, income: number): number {
  return Math.round((income * (Number(percent) || 0)) / 100)
}

export interface MonthIncomeTotals {
  received: number
  expected: number
}

/** Shared month income read so envelopes use the same figures as the Budget page. */
export async function loadMonthIncomeTotals(
  householdId: string,
  month: string
): Promise<MonthIncomeTotals> {
  const [year, monthNumber] = month.split('-').map(Number)
  const next = new Date(year, monthNumber, 1)
  const nextStart = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`

  const { data } = await supabase
    .from('transactions')
    .select('amount, received_amount, status, parent_income_id')
    .eq('household_id', householdId)
    .eq('type', 'income')
    .gte('date', `${month}-01`)
    .lt('date', nextStart)
    .not('type', 'eq', 'adjustment')

  const rows = data || []
  const receipts = rows.filter((row) => row.parent_income_id && row.status === 'received')
  const parents = rows.filter(
    (row) => !row.parent_income_id && row.status !== 'cancelled'
  )
  // A one-shot received row has no child receipts. Progressive income is
  // counted through the receipts that actually landed, using each receipt's
  // own date so money is attributed to the month it arrived.
  const oneShotReceived = parents
    .filter((row) => row.status === 'received' && !(row.received_amount || 0))
    .reduce((sum, row) => sum + row.amount, 0)
  const receivedFromReceipts = receipts.reduce((sum, row) => sum + row.amount, 0)
  const expected = parents
    .filter((row) => row.status === 'expected' || row.status === 'partially_received')
    .reduce((sum, row) => sum + (row.amount - (row.received_amount || 0)), 0)

  return { received: oneShotReceived + receivedFromReceipts, expected }
}

export interface EnvelopeSummary {
  percent: number
  planned: number
  funded: number
  income: number
  received: number
}

/** Reads the planned amount for one kind of bucket (savings, debt, spending…). */
export async function loadEnvelopeSummary(
  householdId: string,
  month: string,
  kind: AllocationKind
): Promise<EnvelopeSummary> {
  const [{ lines }, totals] = await Promise.all([
    loadAllocationPlan(householdId, month),
    loadMonthIncomeTotals(householdId, month),
  ])

  const percent = lines
    .filter((line) => line.kind === kind)
    .reduce((sum, line) => sum + (Number(line.percent) || 0), 0)
  const income = totals.received + totals.expected

  return {
    percent,
    planned: allocationAmount(percent, income),
    funded: allocationAmount(percent, totals.received),
    income,
    received: totals.received,
  }
}

export function linesToDraft(lines: AllocationLine[]): AllocationDraftLine[] {
  return lines.map((line) => ({
    id: line.id,
    name: line.name,
    kind: line.kind,
    percent: Number(line.percent) || 0,
  }))
}

export function templateToDraft(template: AllocationTemplate): AllocationDraftLine[] {
  return template.lines.map((line) => ({ ...line }))
}
