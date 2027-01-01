import { useMemo, useState } from 'react'
import { ArrowRightLeft, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatCurrency } from '@/lib/utils'
import type { BudgetGroup, BudgetItem, Debt, SavingsGoal } from '@/types'
import { Modal } from '@/components/ui/Modal'
import { useDialog } from '@/components/ui/Dialog'

interface BudgetGroupsProps {
  budgetId: string | null
  groups: BudgetGroup[]
  items: BudgetItem[]
  debts: Debt[]
  goals: SavingsGoal[]
  availableIncome: number
  onChanged: () => void
  onAddItem: (groupId: string) => void
  onEditItem: (item: BudgetItem) => void
  onDeleteItem: (item: BudgetItem) => void
  onPayItem: (item: BudgetItem) => void
  onToggleHistory: (item: BudgetItem) => void
  onMoveItem: (item: BudgetItem, groupId: string | null) => void
  renderHistory: (item: BudgetItem) => React.ReactNode
}

const pctLabel = (p: number | null | undefined) =>
  p === null || p === undefined ? '' : `${Math.round(p * 10) / 10}%`

/**
 * Percentage-category view of the budget. Each group is a named share of
 * income holding its own items; the allocation bar across the top advances
 * as groups are planned, and a warning appears when the shares promise
 * more than the month contains. Group edits re-derive percent-based items
 * in that group for the month.
 */
export function BudgetGroups({
  budgetId,
  groups,
  items,
  debts,
  goals,
  availableIncome,
  onChanged,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onPayItem,
  onToggleHistory,
  onMoveItem,
  renderHistory,
}: BudgetGroupsProps) {
  const { confirm: dialogConfirm } = useDialog()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editingGroup, setEditingGroup] = useState<BudgetGroup | null>(null)
  const [groupForm, setGroupForm] = useState({ name: '', percent: '' })
  const [savingGroup, setSavingGroup] = useState(false)
  const [showTemplate, setShowTemplate] = useState(false)

  const groupTarget = (g: BudgetGroup) =>
    g.percent === null || g.percent === undefined ? null : Math.round((availableIncome * Number(g.percent)) / 100)

  const itemsOf = (groupId: string) => items.filter((i) => i.group_id === groupId)
  const ungrouped = items.filter((i) => !i.group_id && !groups.some((g) => g.id === i.group_id))

  const totals = useMemo(() => {
    const plannedPct = groups.reduce(
      (sum, g) => sum + (g.percent === null || g.percent === undefined ? 0 : Number(g.percent)),
      0
    )
    return { plannedPct: Math.round(plannedPct * 10) / 10 }
  }, [groups])

  const over100 = totals.plannedPct > 100
  const leftPct = Math.max(0, Math.round((100 - totals.plannedPct) * 10) / 10)

  const openGroupEditor = (g: BudgetGroup) => {
    setEditingGroup(g)
    setGroupForm({ name: g.name, percent: g.percent === null ? '' : String(g.percent) })
  }

  const saveGroup = async () => {
    if (!editingGroup || !groupForm.name.trim()) return
    setSavingGroup(true)
    const pct = groupForm.percent.trim() === '' ? null : Math.min(100, Math.max(0, Number(groupForm.percent) || 0))
    const { error } = await supabase
      .from('budget_groups')
      .update({ name: groupForm.name.trim(), percent: pct, updated_at: new Date().toISOString() })
      .eq('id', editingGroup.id)
    if (!error && pct !== null) {
      // Items inside keep their own amounts, but a group-percent item would
      // be re-derived next fetch; nothing else needs rewriting here.
      const groupItems = items.filter((i) => i.group_id === editingGroup.id && (i.percent_of_income ?? 0) > 0)
      const target = Math.round((availableIncome * pct) / 100)
      for (const item of groupItems) {
        await supabase.from('budget_items').update({ budgeted_amount: target }).eq('id', item.id)
      }
    }
    setSavingGroup(false)
    setEditingGroup(null)
    onChanged()
  }

  const deleteGroup = async (g: BudgetGroup) => {
    if (!(await dialogConfirm(`Delete the "${g.name}" percentage category? Its items stay in the budget as Ungrouped.`))) return
    const { error } = await supabase.from('budget_groups').delete().eq('id', g.id)
    if (!error) onChanged()
  }

  const applyTemplate = async (template: { name: string; percent: number }[]) => {
    if (!budgetId) return
    const householdId = groups[0]?.household_id
    if (!householdId) return
    const existing = new Set(groups.map((g) => g.name.toLowerCase()))
    const rows = template
      .filter((t) => !existing.has(t.name.toLowerCase()))
      .map((t, i) => ({
        budget_id: budgetId,
        household_id: householdId,
        name: t.name,
        percent: t.percent,
        sort_order: groups.length + i,
      }))
    if (rows.length > 0) await supabase.from('budget_groups').insert(rows)
    setShowTemplate(false)
    onChanged()
  }

  const remainingPct = 100 - totals.plannedPct

  const renderItemRows = (list: BudgetItem[]) =>
    list.map((item) => {
      const remaining = item.budgeted_amount - item.spent_amount
      const isFullyPaid = item.budgeted_amount > 0 && item.spent_amount >= item.budgeted_amount
      const pctUsed = item.budgeted_amount > 0 ? Math.min((item.spent_amount / item.budgeted_amount) * 100, 999) : 0
      const debtName = item.debt_id ? debts.find((d) => d.id === item.debt_id)?.lender_name : null
      const goalName = item.savings_goal_id ? goals.find((g) => g.id === item.savings_goal_id)?.name : null
      const itemName = debtName ?? goalName ?? item.category?.name ?? item.custom_name ?? 'Budget item'
      const amounts = [
        { label: 'Planned', value: formatCurrency(item.budgeted_amount), cls: 'font-medium text-text' },
        { label: 'Spent', value: formatCurrency(item.spent_amount), cls: item.spent_amount > 0 ? 'font-medium text-text' : 'text-text-muted' },
        { label: 'Remaining', value: `${remaining >= 0 ? '' : '−'}${formatCurrency(Math.abs(remaining))}`, cls: `font-medium ${remaining >= 0 ? 'text-success' : 'text-danger'}` },
      ]
      return (
        <div key={item.id}>
          <div className="border-b border-border px-4 py-3 last:border-b-0 hover:bg-surface-alt/50">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium leading-snug text-text">{itemName}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {debtName && <span className="rounded bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">Debt</span>}
                  {goalName && <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] font-medium text-success">Savings goal</span>}
                  {!item.group_id && <span className="rounded bg-surface-alt px-1.5 py-0.5 text-[10px] font-medium text-text-muted">Ungrouped item</span>}
                  {item.is_recurring && <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">Recurring</span>}
                  {(item.percent_of_income ?? 0) > 0 && (
                    <span className="rounded bg-cta/10 px-1.5 py-0.5 text-[10px] font-medium text-cta">
                      {pctLabel(item.percent_of_income)} of income
                    </span>
                  )}
                  {isFullyPaid && <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10px] font-medium text-success">Paid</span>}
                </div>
              </div>
              {/* Desktop amounts */}
              <div className="hidden shrink-0 items-center gap-5 text-sm sm:flex">
                {amounts.map((a) => (
                  <div key={a.label} className="text-right">
                    <p className="text-[11px] uppercase tracking-wide text-text-muted">{a.label}</p>
                    <p className={`tabular-nums ${a.cls}`}>{a.value}</p>
                  </div>
                ))}
                <div className="hidden items-center gap-2 lg:flex">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-alt" aria-hidden>
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${pctUsed >= 100 ? 'bg-danger' : pctUsed >= 80 ? 'bg-warning' : 'bg-cta'}`}
                      style={{ transform: `scaleX(${Math.min(pctUsed / 100, 1)})` }}
                    />
                  </div>
                  <span className={`text-xs ${pctUsed >= 100 ? 'font-medium text-danger' : 'text-text-muted'}`}>{Math.round(pctUsed)}%</span>
                </div>
              </div>
            </div>

            {/* Mobile amounts: always fully visible, stacked under the name */}
            <div className="mt-2.5 grid grid-cols-3 gap-2 sm:hidden">
              {amounts.map((a) => (
                <div key={a.label} className="min-w-0">
                  <p className="truncate text-[10px] uppercase tracking-wide text-text-muted">{a.label}</p>
                  <p className={`tabular-nums truncate text-sm ${a.cls}`}>{a.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <label className="flex min-w-[11rem] flex-1 items-center gap-2 sm:flex-none">
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-text-muted">
                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden />Move to
                </span>
                <select
                  value={item.group_id ?? ''}
                  onChange={(e) => onMoveItem(item, e.target.value || null)}
                  className="input-field text-xs"
                  aria-label={`Move ${itemName} to a percentage category`}
                >
                  <option value="">Ungrouped</option>
                  {groups
                    .filter((g) => g.name.toLowerCase() !== 'ungrouped')
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                        {g.percent !== null && g.percent !== undefined ? ` — ${pctLabel(g.percent)}` : ''}
                      </option>
                    ))}
                </select>
              </label>
              <div className="row-actions ml-auto">
                {!isFullyPaid && (
                  <button
                    type="button"
                    onClick={() => onPayItem(item)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-cta/10 px-2.5 py-1.5 text-xs font-medium text-cta hover:bg-cta/20 cursor-pointer"
                  >
                    Pay
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleHistory(item)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-alt cursor-pointer"
                  aria-label="Payment history"
                >
                  History
                </button>
                <button
                  type="button"
                  onClick={() => onEditItem(item)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-alt cursor-pointer"
                  aria-label="Edit item"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-danger hover:bg-danger/5 cursor-pointer"
                  aria-label="Delete item"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </div>
          {renderHistory(item)}
        </div>
      )
    })

  const renderGroup = (g: BudgetGroup) => {
    const groupItems = itemsOf(g.id)
    const target = groupTarget(g)
    const planned = groupItems.reduce((s, i) => s + i.budgeted_amount, 0)
    const spent = groupItems.reduce((s, i) => s + i.spent_amount, 0)
    const isUngrouped = g.name.toLowerCase() === 'ungrouped'
    const remaining = planned - spent
    const pctUsed = planned > 0 ? Math.min((spent / planned) * 100, 999) : 0
    const overTarget = target !== null && planned > target
    const isCollapsed = !!collapsed[g.id]
    return (
      <section key={g.id} className="card card-hover overflow-hidden p-0">
        <header className="flex flex-col gap-3 border-b border-border bg-surface-alt/40 px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => ({ ...c, [g.id]: !c[g.id] }))}
            className="flex w-full min-w-0 items-center gap-2 text-left sm:w-auto sm:flex-1 cursor-pointer"
            aria-expanded={!isCollapsed}
          >
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-text-muted transition-transform duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${isCollapsed ? '-rotate-90' : ''}`}
              aria-hidden
            />
            <span className="min-w-0 flex-1 break-words text-base font-semibold leading-snug text-text">{g.name}</span>
            {g.percent !== null && g.percent !== undefined && (
              <span className="tabular-nums shrink-0 rounded-full bg-cta/10 px-2 py-0.5 text-xs font-semibold text-cta">
                {pctLabel(g.percent)}
              </span>
            )}
          </button>
          <div className="tabular-nums grid grid-cols-3 gap-2 text-xs leading-tight sm:flex sm:items-center sm:gap-4 sm:text-sm">
            <span className="text-text-muted">
              Spent <span className="font-medium text-text">{formatCurrency(spent)}</span>
            </span>
            <span className="text-text-muted">
              {target !== null ? (
                <>
                  of <span className="font-medium text-text">{formatCurrency(target)}</span> target
                </>
              ) : (
                <>
                  Planned <span className="font-medium text-text">{formatCurrency(planned)}</span>
                </>
              )}
            </span>
            <span className={`font-medium ${remaining >= 0 ? 'text-success' : 'text-danger'}`}>
              {remaining >= 0 ? '' : '−'}{formatCurrency(Math.abs(remaining))} left
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!isUngrouped && (
              <>
                <button
                  type="button"
                  onClick={() => openGroupEditor(g)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-muted hover:bg-surface-alt cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
                </button>
                <button
                  type="button"
                  onClick={() => deleteGroup(g)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2 py-1.5 text-xs font-medium text-danger hover:bg-danger/5 cursor-pointer"
                  aria-label={`Delete ${g.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onAddItem(g.id)}
              className="btn-primary ml-auto inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:ml-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add item
            </button>
          </div>
        </header>

        {target !== null && (
          <div className="px-4 pt-3">
            <div
              className="h-2 overflow-hidden rounded-full bg-surface-alt"
              role="progressbar"
              aria-valuenow={Math.min(Math.round(pctUsed), 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${g.name} progress`}
            >
              <div
                className={`h-full origin-left rounded-full transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
                  pctUsed >= 100 ? 'bg-danger' : pctUsed >= 80 ? 'bg-warning' : 'bg-cta'
                }`}
                style={{ transform: `scaleX(${Math.min(pctUsed / 100, 1)})` }}
              />
            </div>
            {overTarget && (
              <p className="mt-1.5 text-xs font-medium text-danger">
                Items here plan {formatCurrency(planned)}, which is {formatCurrency(planned - (target ?? 0))} over this
                category&rsquo;s {pctLabel(g.percent)} share.
              </p>
            )}
          </div>
        )}

        {!isCollapsed &&
          (groupItems.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-text-muted">
              No items yet in {g.name}. Add the first one — a debt to pay, a goal to fund, or a regular spend.
            </p>
          ) : (
            <div>{renderItemRows(groupItems)}</div>
          ))}
      </section>
    )
  }

  return (
    <div className="space-y-5">
      {/* Allocation overview */}
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-text">How this month is shared</h2>
            <p className="text-xs text-text-muted">
              {totals.plannedPct}% planned
              {over100 ? (
                <span className="font-medium text-danger"> — that is {Math.round((totals.plannedPct - 100) * 10) / 10}% over the whole month.</span>
              ) : (
                <> · {leftPct}% still free to assign</>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTemplate((s) => !s)}
            className="text-xs font-medium text-cta hover:text-cta-light cursor-pointer"
          >
            {showTemplate ? 'Close templates' : 'Start from a template'}
          </button>
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-alt" role="img" aria-label={`Allocation bar: ${totals.plannedPct}% planned`}>
          {groups
            .filter((g) => g.percent)
            .map((g) => (
              <div
                key={g.id}
                className="h-full border-r border-surface"
                style={{ width: `${Math.min(100, Number(g.percent))}%`, backgroundColor: 'var(--color-cta)' }}
                title={`${g.name} ${pctLabel(g.percent)}`}
              />
            ))}
          <div className="h-full flex-1 bg-surface-alt" aria-hidden />
        </div>
        {groups.filter((g) => g.percent).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
            {groups
              .filter((g) => g.percent)
              .map((g) => (
                <span key={g.id} className="tabular-nums">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-cta align-middle" aria-hidden />
                  {g.name} {pctLabel(g.percent)}
                </span>
              ))}
            {remainingPct > 0 && <span className="tabular-nums">Free {pctLabel(remainingPct)}</span>}
          </div>
        )}

        {showTemplate && (
          <div className="mt-4 space-y-2 border-t border-border pt-4">
            {[
              {
                name: 'Home percentages',
                note: 'Essentials 55 · Savings 15 · Debt 10 · Investment 15 · Fun 5',
                groups: [
                  { name: 'Essentials', percent: 55 },
                  { name: 'Savings', percent: 15 },
                  { name: 'Debt', percent: 10 },
                  { name: 'Investment', percent: 15 },
                  { name: 'Fun', percent: 5 },
                ],
              },
              {
                name: '50 / 30 / 20',
                note: 'Needs 50 · Wants 30 · Savings 20',
                groups: [
                  { name: 'Needs', percent: 50 },
                  { name: 'Wants', percent: 30 },
                  { name: 'Savings', percent: 20 },
                ],
              },
              {
                name: 'Debt first',
                note: 'Essentials 55 · Debt 25 · Savings 15 · Buffer 5',
                groups: [
                  { name: 'Essentials', percent: 55 },
                  { name: 'Debt', percent: 25 },
                  { name: 'Savings', percent: 15 },
                  { name: 'Buffer', percent: 5 },
                ],
              },
            ].map((tpl) => (
              <div key={tpl.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5">
                <div>
                  <p className="text-sm font-medium text-text">{tpl.name}</p>
                  <p className="text-xs text-text-muted">{tpl.note}</p>
                </div>
                <button
                  type="button"
                  onClick={() => applyTemplate(tpl.groups)}
                  className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-alt cursor-pointer"
                >
                  Use template
                </button>
              </div>
            ))}
            <p className="text-[11px] text-text-muted">Percentage categories you already have are kept; only missing ones are added. Rename or re-weight any of them after.</p>
          </div>
        )}
      </div>

      {groups.map(renderGroup)}

      {ungrouped.length > 0 && (
        <section className="card overflow-hidden p-0">
          <header className="flex items-center justify-between gap-3 border-b border-border bg-surface-alt/40 px-4 py-3.5">
            <h3 className="text-base font-semibold text-text">Ungrouped</h3>
            <span className="text-xs text-text-muted">Not in a percentage category yet — use Move to on each item</span>
          </header>
          <div>{renderItemRows(ungrouped)}</div>
        </section>
      )}

      <Modal
        open={!!editingGroup}
        title="Edit percentage category"
        description="Rename it, or change its share of the month. Items inside keep their own amounts."
        onClose={() => setEditingGroup(null)}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditingGroup(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={() => void saveGroup()} disabled={savingGroup || !groupForm.name.trim()} className="btn-primary">
              {savingGroup ? 'Saving…' : 'Save percentage category'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="bg-name" className="label">Percentage category name</label>
            <input id="bg-name" type="text" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} className="input-field" placeholder="e.g. Essentials" autoFocus />
          </div>
          <div>
            <label htmlFor="bg-percent" className="label">Share of monthly income (%)</label>
            <input
              id="bg-percent"
              type="number"
              min={0}
              max={100}
              step="0.01"
              inputMode="decimal"
              value={groupForm.percent}
              onChange={(e) => setGroupForm({ ...groupForm, percent: e.target.value })}
              className="input-field"
              placeholder="Leave blank for no target share"
            />
            <p className="mt-1 text-xs text-text-muted">
              {groupForm.percent.trim()
                ? `That is ${formatCurrency(Math.round((availableIncome * (Number(groupForm.percent) || 0)) / 100))} of this month's ${formatCurrency(availableIncome)}.`
                : 'No percentage target — items inside set their own amounts.'}
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
