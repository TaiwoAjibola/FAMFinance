import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { formatCurrency, getCurrentMonth, getMonthLabel, previousMonth, nextMonth } from '@/lib/utils'
import { reverseTransaction } from '@/lib/transactions'
import { useDraft, clearDraft } from '@/lib/draft'
import { SUGGESTED_EXPENSE_CATEGORIES, SUGGESTED_INCOME_CATEGORIES } from '@/lib/categories'
import { Layout } from '@/components/layout/Layout'
import { AllocationPlanCard } from '@/components/finance/AllocationPlanCard'
import { BudgetGroups } from '@/components/finance/BudgetGroups'
import type { BudgetGroup, Debt, SavingsGoal } from '@/types'
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Tag, Settings, Wallet, History, Users, Ban } from 'lucide-react'
import { IconButton } from '@/components/ui/IconButton'
import { Modal } from '@/components/ui/Modal'
import type { Category, BudgetItem, MonthlyBudget, Account, BudgetPayment, ExternalObligation, ObligationPayment, Transaction } from '@/types'
import { useDialog } from '@/components/ui/Dialog'

const OBLIGATION_TYPE_LABELS: Record<string, string> = {
  family_support: 'Family support',
  staff_wage: 'Staff wage',
  savings_pool: 'Savings pool / ajo',
  diaspora_fund: 'Diaspora fund',
  counterparty: 'Counterparty',
  other: 'Other',
}

const RELATIONSHIP_LABELS: Record<string, string> = {
  family: 'Family',
  friend: 'Friend',
  relative: 'Relative',
  staff: 'Staff',
  partner: 'Partner',
  other: 'Other',
}

function obligationTypeLabel(value: string): string {
  return OBLIGATION_TYPE_LABELS[value] || value
}

function relationshipLabel(value: string): string {
  return RELATIONSHIP_LABELS[value] || value
}

export function BudgetPage() {
  const { user } = useAuth()
  const { alert: dialogAlert, confirm: dialogConfirm } = useDialog()
  const { household } = useHousehold()
  const [currentMonth, setCurrentMonth] = useState(getCurrentMonth())
  const [budget, setBudget] = useState<MonthlyBudget | null>(null)
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([])
  const [budgetGroups, setBudgetGroups] = useState<BudgetGroup[]>([])
  const [budgetGroupsState, setBudgetGroupsState] = useState<BudgetGroup[]>([])
  const [debts, setDebts] = useState<Debt[]>([])
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([])
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupPercent, setNewGroupPercent] = useState('')
  const [savingGroup, setSavingGroup] = useState(false)
  // The household's reusable item names (stored in the categories table).
  // These are item names, like Internet or Transport — NOT the percentage
  // categories. The percentage categories are budget_groups.
  const [itemNames, setItemNames] = useState<Category[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [monthOverview, setMonthOverview] = useState({ expectedIncome: 0, receivedIncome: 0, plannedCount: 0, plannedTotal: 0 })
  const availableIncome = monthOverview.receivedIncome + monthOverview.expectedIncome
  const [loading, setLoading] = useState(true)

  // Budget item forms
  const [addingItem, setAddingItem] = useState(false)
  const [editingItem, setEditingItem] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ budgeted_amount: '', is_recurring: false, use_percent: false, percent: '', group_id: '' })
  const [addForm, setAddForm] = useState({
    mode: 'category' as 'category' | 'custom',
    category_id: '',
    custom_name: '',
    budgeted_amount: '',
    is_recurring: false,
    use_percent: false,
    percent: '',
    group_id: '',
    link: '' as '' | 'debt' | 'goal',
    link_id: '',
  })
  const [saving, setSaving] = useState(false)

  // Payment form
  const [payingItem, setPayingItem] = useState<string | null>(null)
  const [payForm, setPayForm] = useState({ amount: '', date: new Date().toISOString().split('T')[0], account_id: '', notes: '' })
  const [paying, setPaying] = useState(false)

  // Payment history
  const [showPayments, setShowPayments] = useState<string | null>(null)
  const [itemPayments, setItemPayments] = useState<Record<string, BudgetPayment[]>>({})

  // Category management
  const [showCategories, setShowCategories] = useState(false)
  const [addingCategory, setAddingCategory] = useState(false)
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [catForm, setCatForm] = useState({ name: '' })
  const [catSaving, setCatSaving] = useState(false)

  // External obligations (family support, counterparties, staff wages, ajo/cooperatives, diaspora funders)
  const [externalObligations, setExternalObligations] = useState<ExternalObligation[]>([])
  const [showObligations, setShowObligations] = useState(false)
  const [obligationForm, setObligationForm] = useState({ person_name: '', relationship: 'family', obligation_type: 'family_support', amount: '', due_date: '', notes: '' })
  const [editingObligation, setEditingObligation] = useState<string | null>(null)
  const [savingObligation, setSavingObligation] = useState(false)
  const [payingObligation, setPayingObligation] = useState<string | null>(null)
  const [obligationPayForm, setObligationPayForm] = useState({ amount: '', date: new Date().toISOString().split('T')[0], account_id: '', notes: '' })
  const [payingObligationSaving, setPayingObligationSaving] = useState(false)
  const [obligationPayments, setObligationPayments] = useState<Record<string, ObligationPayment[]>>({})
  const [showObligationPayments, setShowObligationPayments] = useState<string | null>(null)
  useDraft(household?.id, 'budget-add-form', addForm, setAddForm, addingItem)
  useDraft(household?.id, 'budget-edit-form', editForm, setEditForm, !!editingItem)
  useDraft(household?.id, 'budget-pay-form', payForm, setPayForm, !!payingItem)
  useDraft(household?.id, 'budget-obligation-form', obligationForm, setObligationForm, showObligations)
  useDraft(household?.id, 'budget-cat-form', catForm, setCatForm, addingCategory || !!editingCategory)
  useDraft(household?.id, 'budget-group-create', { name: newGroupName, percent: newGroupPercent }, (v) => { setNewGroupName(v.name); setNewGroupPercent(v.percent) }, true)

  useEffect(() => {
    if (!household) return
    fetchData()
  }, [household, currentMonth])

  async function fetchData(opts?: { silent?: boolean }) {
    if (!household) return
    if (!opts?.silent) setLoading(true)

    let { data: budgetData } = await supabase
      .from('monthly_budgets')
      .select('*')
      .eq('household_id', household.id)
      .eq('month', currentMonth)
      .single()

    if (!budgetData) {
      const { data: newBudget } = await supabase
        .from('monthly_budgets')
        .insert({ household_id: household.id, month: currentMonth })
        .select()
        .single()
      budgetData = newBudget
      if (budgetData) await copyRecurringItems(household.id, budgetData.id)
    }

    setBudget(budgetData)

    const { data: cats } = await supabase
      .from('categories')
      .select('*')
      .eq('household_id', household.id)
      .eq('type', 'expense')
      .order('sort_order')
    setItemNames(cats || [])

    const { data: accts } = await supabase
      .from('accounts')
      .select('*')
      .eq('household_id', household.id)
      .eq('is_active', true)
      .order('name')
    setAccounts(accts || [])

    let fetchedItems: BudgetItem[] = []
    if (budgetData) {
      const { data: items } = await supabase
        .from('budget_items')
        .select('*, category:categories(*)')
        .eq('budget_id', budgetData.id)
      fetchedItems = items || []
      setBudgetItems(fetchedItems)

      const { data: groupRows } = await supabase
        .from('budget_groups')
        .select('*')
        .eq('budget_id', budgetData.id)
        .order('sort_order', { ascending: true })
      setBudgetGroups((groupRows as BudgetGroup[]) || [])
      setBudgetGroupsState((groupRows as BudgetGroup[]) || [])

      const { data: debtRows } = await supabase
        .from('debts')
        .select('*')
        .eq('household_id', household.id)
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
      setDebts((debtRows as Debt[]) || [])

      const { data: goalRows } = await supabase
        .from('savings_goals')
        .select('*')
        .eq('household_id', household.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
      setSavingsGoals((goalRows as SavingsGoal[]) || [])

      // Fetch payments for all items
      if (items && items.length > 0) {
        const itemIds = items.map((i) => i.id)
        const { data: payments } = await supabase
          .from('budget_payments')
          .select('*, account:accounts(name)')
          .in('budget_item_id', itemIds)
          .order('date', { ascending: false })

        const grouped: Record<string, BudgetPayment[]> = {}
        for (const item of items) {
          grouped[item.id] = (payments || []).filter((p) => p.budget_item_id === item.id)
        }
        setItemPayments(grouped)
      } else {
        setItemPayments({})
      }
    }

    // Month overview: expected vs received income, and planned expenses
    const monthStart = currentMonth + '-01'
    const [y, m] = currentMonth.split('-').map(Number)
    const nextMonthDate = new Date(y, m, 1) // month is 0-indexed: y, m => next month
    const nextStart = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}-01`
    const [incomeRes, plannedRes] = await Promise.all([
      supabase
        .from('transactions')
        .select('amount, received_amount, status, parent_income_id')
        .eq('household_id', household.id)
        .eq('type', 'income')
        .gte('date', monthStart)
        .lt('date', nextStart),
      supabase
        .from('planned_expenses')
        .select('id, amount, status')
        .eq('household_id', household.id)
        .eq('target_month', currentMonth)
        .neq('status', 'cancelled'),
    ])

    const incomeRows = incomeRes.data || []
    const parents = incomeRows.filter((t) => !t.parent_income_id && t.status !== 'cancelled')
    const oneShotReceived = parents
      .filter((p) => p.status === 'received' && !(p.received_amount || 0))
      .reduce((sum, p) => sum + p.amount, 0)
    const progressiveReceived = parents.reduce((sum, p) => sum + (p.received_amount || 0), 0)
    const overview = {
      expectedIncome: parents
        .filter((p) => p.status === 'expected' || p.status === 'partially_received')
        .reduce((sum, p) => sum + (p.amount - (p.received_amount || 0)), 0),
      receivedIncome: oneShotReceived + progressiveReceived,
      plannedCount: (plannedRes.data || []).length,
      plannedTotal: (plannedRes.data || [])
        .filter((p) => p.status !== 'paid')
        .reduce((sum, p) => sum + p.amount, 0),
    }
    setMonthOverview(overview)

    // Keep the stored monthly income in sync so percent-based items and any
    // future reports read from the same figure the page shows.
    const totalIncome = overview.receivedIncome + overview.expectedIncome
    if (budgetData && budgetData.total_income !== totalIncome) {
      await supabase.from('monthly_budgets').update({ total_income: totalIncome }).eq('id', budgetData.id)
      setBudget({ ...budgetData, total_income: totalIncome })
    }

    // Percent-based items are derived from income. Recompute their budgeted
    // amount when income changes so the list and totals stay truthful.
    const percentItems = fetchedItems.filter((item) => (item.percent_of_income ?? 0) > 0)
    const updatedAmounts: Record<string, number> = {}
    for (const item of percentItems) {
      const expected = Math.round((totalIncome * (item.percent_of_income ?? 0)) / 100)
      if (expected !== item.budgeted_amount) {
        updatedAmounts[item.id] = expected
        await supabase.from('budget_items').update({ budgeted_amount: expected }).eq('id', item.id)
      }
    }
    if (Object.keys(updatedAmounts).length > 0) {
      setBudgetItems((current) => current.map((item) => (
        updatedAmounts[item.id] !== undefined ? { ...item, budgeted_amount: updatedAmounts[item.id] } : item
      )))
    }

    await fetchObligationData()

    setLoading(false)
  }

  const fetchObligationData = async () => {
    if (!household) return
    const { data: obligations } = await supabase
      .from('external_obligations')
      .select('*')
      .eq('household_id', household.id)
      .order('created_at', { ascending: false })
    setExternalObligations((obligations as ExternalObligation[]) || [])

    const { data: obligationPaymentRows } = await supabase
      .from('obligation_payments')
      .select('*')
      .eq('household_id', household.id)
      .order('date', { ascending: false })
    const groupedObligationPayments: Record<string, ObligationPayment[]> = {}
    for (const payment of (obligationPaymentRows as ObligationPayment[]) || []) {
      if (!groupedObligationPayments[payment.obligation_id]) groupedObligationPayments[payment.obligation_id] = []
      groupedObligationPayments[payment.obligation_id].push(payment)
    }
    setObligationPayments(groupedObligationPayments)
  }

  const copyRecurringItems = async (householdId: string, newBudgetId: string) => {
    const prevMonth = previousMonth(currentMonth)
    const { data: prevBudget } = await supabase
      .from('monthly_budgets')
      .select('id')
      .eq('household_id', householdId)
      .eq('month', prevMonth)
      .single()

    if (!prevBudget) return

    const { data: prevItems } = await supabase
      .from('budget_items')
      .select('*')
      .eq('budget_id', prevBudget.id)

    if (!prevItems) return

    // Carry the percentage categories forward with the recurring items
    // inside them, so next month starts from the same plan shape.
    const { data: prevGroups } = await supabase
      .from('budget_groups')
      .select('*')
      .eq('budget_id', prevBudget.id)
      .order('sort_order', { ascending: true })

    const groupIdMap = new Map<string, string>()
    if (prevGroups && prevGroups.length > 0) {
      const { data: newGroups } = await supabase
        .from('budget_groups')
        .insert(
          (prevGroups as BudgetGroup[]).map((g) => ({
            budget_id: newBudgetId,
            household_id: g.household_id,
            name: g.name,
            percent: g.percent,
            sort_order: g.sort_order,
          }))
        )
        .select('id, name')
      for (const created of newGroups || []) {
        const source = (prevGroups as BudgetGroup[]).find((g) => g.name === created.name)
        if (source) groupIdMap.set(source.id, created.id)
      }
    }

    const itemsToCopy = (prevItems || []).filter(
      (item) => item.is_recurring || (item.percent_of_income ?? 0) > 0
    )

    if (itemsToCopy.length === 0) return

    const newItems = itemsToCopy.map((item) => ({
      budget_id: newBudgetId,
      group_id: item.group_id ? groupIdMap.get(item.group_id) ?? null : null,
      category_id: item.category_id,
      custom_name: item.custom_name,
      budgeted_amount: item.budgeted_amount,
      spent_amount: 0,
      is_recurring: item.is_recurring,
      percent_of_income: item.percent_of_income ?? null,
      debt_id: item.debt_id ?? null,
      savings_goal_id: item.savings_goal_id ?? null,
    }))

    await supabase.from('budget_items').insert(newItems)
  }

  // --- Item name CRUD (reusable names stored in categories) ---

  const addSuggestedItemNames = async () => {
    if (!household) return
    // Check every item name, not just the expense ones this page lists, so
    // income suggestions are never added twice.
    const { data: all } = await supabase
      .from('categories')
      .select('name, sort_order')
      .eq('household_id', household.id)
    const existing = new Set((all || []).map((c) => c.name.toLowerCase()))
    const maxOrder = (all || []).reduce((max, c) => Math.max(max, c.sort_order), -1)
    const missing = [...SUGGESTED_EXPENSE_CATEGORIES, ...SUGGESTED_INCOME_CATEGORIES]
      .filter((c) => !existing.has(c.name.toLowerCase()))
    if (missing.length === 0) return
    const rows = missing.map((c, i) => ({
      household_id: household.id,
      name: c.name,
      type: SUGGESTED_INCOME_CATEGORIES.includes(c) ? ('income' as const) : ('expense' as const),
      icon: c.icon,
      sort_order: maxOrder + 1 + i,
    }))
    const { data: inserted } = await supabase.from('categories').insert(rows).select('*')
    if (inserted) setItemNames((prev) => [...prev, ...(inserted as Category[])].sort((a, b) => a.sort_order - b.sort_order))
  }

  const handleAddItemName = async () => {
    if (!household || !catForm.name.trim()) return
    setCatSaving(true)
    const maxOrder = itemNames.reduce((max, c) => Math.max(max, c.sort_order), -1)
    const { data: inserted } = await supabase.from('categories').insert({
      household_id: household.id,
      name: catForm.name.trim(),
      type: 'expense',
      sort_order: maxOrder + 1,
    }).select('*').single()
    if (inserted) setItemNames((prev) => [...prev, inserted as Category])
    setCatForm({ name: '' })
    setAddingCategory(false)
    setCatSaving(false)
  }

  const handleUpdateItemName = async (catId: string) => {
    if (!catForm.name.trim()) return
    setCatSaving(true)
    await supabase.from('categories').update({ name: catForm.name.trim() }).eq('id', catId)
    setItemNames((prev) => prev.map((c) => (c.id === catId ? { ...c, name: catForm.name.trim() } : c)))
    setBudgetItems((prev) => prev.map((i) => (i.category_id === catId && i.category ? { ...i, category: { ...i.category, name: catForm.name.trim() } } : i)))
    setEditingCategory(null)
    setCatSaving(false)
  }

  const handleDeleteItemName = async (catId: string) => {
    if (!(await dialogConfirm('Delete this item name? Budget items using it will become unnamed.'))) return
    await supabase.from('categories').delete().eq('id', catId)
    setItemNames((prev) => prev.filter((c) => c.id !== catId))
    setBudgetItems((prev) => prev.map((i) => (i.category_id === catId ? { ...i, category: undefined, category_id: undefined } : i)))
  }

  // --- External obligations (Bet 2: external ecosystem management) ---

  const handleSaveObligation = async () => {
    if (!household) return
    const amount = parseInt(obligationForm.amount) || 0
    if (!obligationForm.person_name.trim() || !amount) return
    if (editingObligation && amount < obligationPaidTotal(editingObligation)) {
      await dialogAlert(`This obligation already has ${formatCurrency(obligationPaidTotal(editingObligation))} recorded in payments. The amount cannot be lower than that.`)
      return
    }
    setSavingObligation(true)
    const fields = {
      person_name: obligationForm.person_name.trim(),
      relationship: obligationForm.relationship || 'family',
      obligation_type: obligationForm.obligation_type || 'family_support',
      amount,
      currency: 'NGN',
      due_date: obligationForm.due_date || null,
      notes: obligationForm.notes?.trim() || null,
    }
    const { error } = editingObligation
      ? await supabase
          .from('external_obligations')
          .update({ ...fields, updated_at: new Date().toISOString() })
          .eq('id', editingObligation)
      : await supabase
          .from('external_obligations')
          .insert({ ...fields, household_id: household.id, status: 'scheduled' })
    if (error) {
      await dialogAlert('Error saving obligation: ' + error.message)
    } else {
      setShowObligations(false)
      setEditingObligation(null)
      setObligationForm({ person_name: '', relationship: 'family', obligation_type: 'family_support', amount: '', due_date: '', notes: '' })
      await fetchObligationData()
    }
    setSavingObligation(false)
  }

  const handleUpdateObligationStatus = async (id: string, status: ExternalObligation['status']) => {
    const { error } = await supabase
      .from('external_obligations')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (!error) await fetchObligationData()
  }

  const handleDeleteObligation = async (id: string) => {
    const paid = obligationPaidTotal(id)
    const message = paid > 0
      ? `Delete this obligation? ${formatCurrency(paid)} of recorded payments will stay in your ledger and account balances.`
      : 'Delete this external obligation?'
    if (!(await dialogConfirm(message))) return
    const { error } = await supabase.from('external_obligations').delete().eq('id', id)
    if (!error) await fetchObligationData()
  }

  const handlePayObligation = async (obligation: ExternalObligation) => {
    if (!user || !household || !obligationPayForm.amount || !obligationPayForm.account_id) return
    const amount = parseInt(obligationPayForm.amount) || 0
    if (amount <= 0) return

    const alreadyPaid = (obligationPayments[obligation.id] || []).reduce((sum, p) => sum + p.amount, 0)
    const remaining = Math.max(obligation.amount - alreadyPaid, 0)
    if (amount > remaining) {
      await dialogAlert(`This payment is more than the ${formatCurrency(remaining)} still outstanding on this obligation.`)
      return
    }
    setPayingObligationSaving(true)

    const { data: txn, error: txnErr } = await supabase
      .from('transactions')
      .insert({
        household_id: household.id,
        account_id: obligationPayForm.account_id,
        category_id: null,
        type: 'expense',
        amount,
        description: `${obligation.person_name} — ${obligationTypeLabel(obligation.obligation_type)} (external obligation)`,
        date: obligationPayForm.date,
        notes: obligationPayForm.notes || null,
        created_by: user.id,
      })
      .select()
      .single()

    if (txnErr) {
      await dialogAlert('Error creating transaction: ' + txnErr.message)
      setPayingObligationSaving(false)
      return
    }

    const { data: freshAccount } = await supabase
      .from('accounts')
      .select('balance')
      .eq('id', obligationPayForm.account_id)
      .single()

    if (freshAccount) {
      await supabase
        .from('accounts')
        .update({ balance: freshAccount.balance - amount })
        .eq('id', obligationPayForm.account_id)
    }

    const { error: paymentErr } = await supabase.from('obligation_payments').insert({
      obligation_id: obligation.id,
      household_id: household.id,
      amount,
      date: obligationPayForm.date,
      account_id: obligationPayForm.account_id,
      notes: obligationPayForm.notes || null,
      transaction_id: txn?.id || null,
    })

    if (paymentErr) {
      // Supabase's client cannot span these writes in one transaction, so undo
      // the transaction/balance before surfacing the error.
      if (freshAccount) {
        await supabase
          .from('accounts')
          .update({ balance: freshAccount.balance })
          .eq('id', obligationPayForm.account_id)
      }
      if (txn?.id) await supabase.from('transactions').delete().eq('id', txn.id)
      await dialogAlert('Error recording obligation payment: ' + paymentErr.message)
      setPayingObligationSaving(false)
      return
    }

    // Only mark the obligation paid once the payment history covers the full
    // amount. Partial payments leave its current status intact.
    if (alreadyPaid + amount >= obligation.amount) {
      await supabase
        .from('external_obligations')
        .update({ status: 'paid', updated_at: new Date().toISOString() })
        .eq('id', obligation.id)
    }

    setPayingObligation(null)
    setObligationPayForm({ amount: '', date: new Date().toISOString().split('T')[0], account_id: '', notes: '' })
    await fetchData({ silent: true })
    setPayingObligationSaving(false)
  }

  const handleRevertObligationPayment = async (payment: ObligationPayment, obligation: ExternalObligation) => {
    if (!(await dialogConfirm(`Revert this payment of ${formatCurrency(payment.amount)}? The money will be returned to the account.`))) return

    if (payment.transaction_id) {
      // Unlink first so the FK from obligation_payments cannot block deleting
      // the ledger transaction. Relink if the reversal fails.
      const { error: unlinkErr } = await supabase
        .from('obligation_payments')
        .update({ transaction_id: null })
        .eq('id', payment.id)
      if (unlinkErr) {
        await dialogAlert('Could not unlink the payment from its expense: ' + unlinkErr.message)
        return
      }
      const { data: txn } = await supabase
        .from('transactions')
        .select('*')
        .eq('id', payment.transaction_id)
        .single()
      if (txn) {
        const error = await reverseTransaction(txn as Transaction)
        if (error) {
          await supabase
            .from('obligation_payments')
            .update({ transaction_id: payment.transaction_id })
            .eq('id', payment.id)
          await dialogAlert('Could not reverse the linked expense: ' + error)
          return
        }
      }
    } else if (payment.account_id) {
      // Legacy payment with no transaction: refund the account directly.
      const { data: acct } = await supabase
        .from('accounts')
        .select('balance')
        .eq('id', payment.account_id)
        .single()
      if (acct) {
        await supabase
          .from('accounts')
          .update({ balance: acct.balance + payment.amount })
          .eq('id', payment.account_id)
      }
    }

    // Delete the payment only after the linked expense has been reversed; the
    // FK from obligation_payments guards against orphaning it in the ledger.
    await supabase.from('obligation_payments').delete().eq('id', payment.id)

    if (obligation.status === 'paid') {
      // Re-check the remaining payments instead of always reopening: another
      // payment may still cover the full obligation.
      const { data: remaining } = await supabase
        .from('obligation_payments')
        .select('amount')
        .eq('obligation_id', obligation.id)
      const remainingTotal = (remaining || []).reduce((sum, p) => sum + (p.amount || 0), 0)
      await supabase
        .from('external_obligations')
        .update({
          status: remainingTotal >= obligation.amount ? 'paid' : 'scheduled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', obligation.id)
    }

    setShowObligationPayments(null)
    await fetchData({ silent: true })
  }

  // --- Budget groups (percentage categories) ---

  const handleCreateGroup = async () => {
    if (!budget || !newGroupName.trim()) return
    setSavingGroup(true)
    const pct = newGroupPercent.trim() === '' ? null : Math.min(100, Math.max(0, Number(newGroupPercent) || 0))
    const maxOrder = budgetGroups.reduce((max, g) => Math.max(max, g.sort_order), -1)
    const { data: created } = await supabase.from('budget_groups').insert({
      budget_id: budget.id,
      household_id: household!.id,
      name: newGroupName.trim(),
      percent: pct,
      sort_order: maxOrder + 1,
    }).select('*').single()
    if (created) {
      const g = created as BudgetGroup
      setBudgetGroupsState((prev) => [...prev, g])
      setBudgetGroups((prev) => [...prev, g])
    }
    setNewGroupName('')
    setNewGroupPercent('')
    setSavingGroup(false)
  }

  // --- Budget item CRUD ---

  // --- Savings sync: ONE savings model shared by Budget and Savings ---
  // A savings budget item (inside a Savings-like percentage category, or
  // explicitly linked) is the SAME goal on the Savings page:
  //   * unlinked savings item  -> find-or-create a goal by name, link it
  //   * linked item            -> keep that goal's MONTHLY target in step
  //     with this month's planned amount (goal target = all-time goal;
  //     the budget item is this month's slice of it)
  // Payments against a linked item already mirror into contributions
  // (handleRecordPayment / handleRevertPayment), so editing either side
  // updates the other. No second copy is ever created.
  const syncSavingsGoalForItem = async (item: BudgetItem, plannedAmount: number) => {
    if (!household) return
    if (item.savings_goal_id) {
      await supabase
        .from('savings_goals')
        .update({ target_amount: Math.max(plannedAmount, item.spent_amount || 0) })
        .eq('id', item.savings_goal_id)
      return
    }
    const name = item.category?.name || item.custom_name || ''
    const lower = name.toLowerCase()
    const groupName = (budgetGroupsState.find((g) => g.id === item.group_id)?.name || '').toLowerCase()
    const looksSavings =
      ['saving', 'savings', 'invest', 'investment', 'deposit', 'thrift', 'emergency'].some((k) => lower.includes(k)) ||
      ['saving', 'savings', 'investment', 'invest'].some((k) => groupName.includes(k))
    if (!looksSavings || !name.trim()) return
    const { data: goals } = await supabase
      .from('savings_goals')
      .select('id, name, target_amount')
      .eq('household_id', household.id)
      .eq('name', name)
      .order('created_at', { ascending: false })
      .limit(1)
    const goal = goals?.[0]
    if (goal) {
      await supabase.from('savings_goals').update({ target_amount: plannedAmount }).eq('id', goal.id)
      await supabase.from('budget_items').update({ savings_goal_id: goal.id }).eq('id', item.id)
      setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, savings_goal_id: goal.id } : i)))
      setSavingsGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, target_amount: plannedAmount } : g)))
    } else {
      const { data: created } = await supabase.from('savings_goals').insert({
        household_id: household.id,
        name: name.trim(),
        target_amount: plannedAmount,
        status: 'active',
      }).select('*').single()
      if (created) {
        await supabase.from('budget_items').update({ savings_goal_id: created.id }).eq('id', item.id)
        setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, savings_goal_id: created.id } : i)))
        setSavingsGoals((prev) => [created as SavingsGoal, ...prev])
      }
    }
  }

  const handleAddItem = async () => {
    if (!budget) return
    const linked = addForm.link !== '' && addForm.link_id !== ''
    if (!linked && addForm.mode === 'category' && !addForm.category_id) return
    if (!linked && addForm.mode === 'custom' && !addForm.custom_name.trim()) return

    let budgeted = parseInt(addForm.budgeted_amount) || 0
    let percent: number | null = null
    if (addForm.use_percent) {
      const pct = parseFloat(addForm.percent) || 0
      if (pct <= 0) return
      budgeted = Math.round((availableIncome * pct) / 100)
      percent = pct
    }
    if (!addForm.use_percent && !budgeted) return
    setSaving(true)

    // 'goal:new' means: create the savings goal from this item first.
    let resolvedLinkId = addForm.link_id
    if (addForm.link === 'goal' && addForm.link_id === 'new') {
      const goalName =
        (addForm.mode === 'category' ? itemNameOptions.find((c) => c.id === addForm.category_id)?.name : undefined) ||
        addForm.custom_name.trim() ||
        'Savings goal'
      const { data: createdGoal } = await supabase.from('savings_goals').insert({
        household_id: household!.id,
        name: goalName,
        target_amount: Math.max(budgeted, 1),
        status: 'active',
      }).select('*').single()
      if (createdGoal) {
        resolvedLinkId = (createdGoal as SavingsGoal).id
        setSavingsGoals((prev) => [createdGoal as SavingsGoal, ...prev])
      }
    }

    const { data: insertedItem } = await supabase.from('budget_items').insert({
      budget_id: budget.id,
      group_id: addForm.group_id || null,
      category_id: linked || addForm.mode !== 'category' ? null : addForm.category_id,
      custom_name: linked || addForm.mode !== 'custom' ? null : addForm.custom_name.trim(),
      budgeted_amount: budgeted,
      spent_amount: 0,
      is_recurring: addForm.is_recurring,
      percent_of_income: percent,
      debt_id: addForm.link === 'debt' && addForm.link_id ? addForm.link_id : null,
      savings_goal_id: addForm.link === 'goal' && resolvedLinkId ? resolvedLinkId : null,
    }).select('*, category:categories(*)').single()
    if (insertedItem) {
      setBudgetItems((prev) => [...prev, insertedItem as BudgetItem])
      if (budgeted > 0 && (linked ? addForm.link === 'goal' : true)) {
        await syncSavingsGoalForItem(insertedItem as BudgetItem, budgeted)
      }
    }

    setAddForm({ mode: 'category', category_id: '', custom_name: '', budgeted_amount: '', is_recurring: false, use_percent: false, percent: '', group_id: '', link: '', link_id: '' })
    if (household) clearDraft(household.id, 'budget-add-form')
    setAddingItem(false)
    setSaving(false)
  }

  const handleUpdateItem = async (itemId: string) => {
    setSaving(true)
    let amount = parseInt(editForm.budgeted_amount) || 0
    let percent: number | null = null
    if (editForm.use_percent) {
      const pct = parseFloat(editForm.percent) || 0
      if (pct > 0) {
        amount = Math.round((availableIncome * pct) / 100)
        percent = pct
      }
    }
    await supabase
      .from('budget_items')
      .update({
        budgeted_amount: amount,
        is_recurring: editForm.is_recurring,
        percent_of_income: editForm.use_percent ? percent : null,
        group_id: editForm.group_id || null,
      })
      .eq('id', itemId)

    const editingItemRow = budgetItems.find((i) => i.id === itemId)
    if (editingItemRow && amount > 0) {
      await syncSavingsGoalForItem(
        { ...editingItemRow, group_id: editForm.group_id || null },
        amount
      )
    }

    setBudgetItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? { ...i, budgeted_amount: amount, is_recurring: editForm.is_recurring, percent_of_income: percent, group_id: editForm.group_id || null }
          : i
      )
    )
    if (household) clearDraft(household.id, 'budget-edit-form')
    setEditingItem(null)
    setSaving(false)
  }

  const handleDeleteItem = async (itemId: string) => {
    if (!(await dialogConfirm('Remove this budget item and all its payments?'))) return

    // Clear budget_item_id on any linked transactions first
    await supabase
      .from('transactions')
      .update({ budget_item_id: null })
      .eq('budget_item_id', itemId)

    // Delete the budget item (cascades to budget_payments)
    const { error } = await supabase.from('budget_items').delete().eq('id', itemId)
    if (error) {
      await dialogAlert('Error deleting budget item: ' + error.message)
      return
    }
    setBudgetItems((prev) => prev.filter((i) => i.id !== itemId))
    setItemPayments((prev) => { const next = { ...prev }; delete next[itemId]; return next })
  }

  // --- Payment recording ---

  const handleRecordPayment = async (item: BudgetItem) => {
    if (!user || !payForm.amount || !payForm.account_id) return
    const amount = parseInt(payForm.amount) || 0
    if (amount <= 0) return
    setPaying(true)

    // 1. Create transaction (expense)
    const { data: txn, error: txnErr } = await supabase
      .from('transactions')
      .insert({
        household_id: household!.id,
        account_id: payForm.account_id,
        category_id: item.category_id || null,
        type: 'expense',
        amount,
        description: getItemName(item) + ' (budget payment)',
        date: payForm.date,
        notes: payForm.notes || null,
        created_by: user.id,
      })
      .select()
      .single()

    if (txnErr) {
      await dialogAlert('Error creating transaction: ' + txnErr.message)
      setPaying(false)
      return
    }

    // 2. Deduct from account balance (read fresh balance)
    const { data: freshAccount } = await supabase
      .from('accounts')
      .select('balance')
      .eq('id', payForm.account_id)
      .single()

    if (freshAccount) {
      await supabase
        .from('accounts')
        .update({ balance: freshAccount.balance - amount })
        .eq('id', payForm.account_id)
    }

    // 3. Create budget payment record
    await supabase.from('budget_payments').insert({
      budget_item_id: item.id,
      amount,
      date: payForm.date,
      account_id: payForm.account_id,
      notes: payForm.notes || null,
      transaction_id: txn?.id || null,
    })

    // 4. Update spent_amount on budget item
    const newSpent = (item.spent_amount || 0) + amount
    await supabase
      .from('budget_items')
      .update({ spent_amount: newSpent })
      .eq('id', item.id)

    // 5. Mirror into the linked real-world record when one exists: a debt
    // repayment, or a savings contribution. The budget stays the plan; the
    // debt/goal pages stay the history. Rollback path reverts both.
    if (item.debt_id) {
      const { data: debtRow } = await supabase.from('debts').select('*').eq('id', item.debt_id).single()
      if (debtRow) {
        const { error: repayErr } = await supabase.from('debt_repayments').insert({
          debt_id: item.debt_id,
          amount,
          date: payForm.date,
          status: 'paid',
          notes: payForm.notes || null,
        })
        if (!repayErr) {
          const newRepaid = Math.min(debtRow.amount, (debtRow.amount_repaid || 0) + amount)
          await supabase
            .from('debts')
            .update({
              amount_repaid: newRepaid,
              status: newRepaid >= debtRow.amount ? 'fully_paid' : debtRow.status,
            })
            .eq('id', item.debt_id)
        }
      }
    } else if (item.savings_goal_id) {
      const { data: goalRow } = await supabase.from('savings_goals').select('*').eq('id', item.savings_goal_id).single()
      if (goalRow) {
        const { error: contribErr } = await supabase.from('savings_contributions').insert({
          savings_goal_id: item.savings_goal_id,
          amount,
          type: 'contribution',
          date: payForm.date,
          notes: payForm.notes || null,
          transaction_id: txn?.id || null,
        })
        if (!contribErr) {
          const newCurrent = (goalRow.current_amount || 0) + amount
          await supabase
            .from('savings_goals')
            .update({
              current_amount: newCurrent,
              status: newCurrent >= goalRow.target_amount && goalRow.target_amount > 0 ? 'completed' : goalRow.status,
            })
            .eq('id', item.savings_goal_id)
        }
      }
    }

    setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, spent_amount: newSpent } : i)))
    setAccounts((prev) => prev.map((a) => (a.id === payForm.account_id ? { ...a, balance: a.balance - amount } : a)))
    setItemPayments((prev) => ({
      ...prev,
      [item.id]: [{ id: `local-${Date.now()}`, budget_item_id: item.id, amount, date: payForm.date, account_id: payForm.account_id, notes: payForm.notes || null, transaction_id: txn?.id || null, created_at: new Date().toISOString() } as BudgetPayment, ...(prev[item.id] || [])],
    }))
    if (household) clearDraft(household.id, 'budget-pay-form')
    setPayingItem(null)
    setPayForm({ amount: '', date: new Date().toISOString().split('T')[0], account_id: '', notes: '' })
    setPaying(false)
    void fetchData({ silent: true })
  }

  const handleRevertPayment = async (payment: BudgetPayment, item: BudgetItem) => {
    if (!(await dialogConfirm(`Revert this payment of ${formatCurrency(payment.amount)}? The money will be returned to the account.`))) return

    // 1. Add money back to account
    const { data: acct } = await supabase
      .from('accounts').select('balance').eq('id', payment.account_id).single()
    if (acct) {
      await supabase
        .from('accounts').update({ balance: acct.balance + payment.amount }).eq('id', payment.account_id)
    }

    // 2. Delete the linked transaction
    if (payment.transaction_id) {
      await supabase.from('transactions').delete().eq('id', payment.transaction_id)
    }

    // 3. Delete the budget payment record
    await supabase.from('budget_payments').delete().eq('id', payment.id)

    // 4. Update spent_amount on budget item
    const newSpent = Math.max(0, (item.spent_amount || 0) - payment.amount)
    await supabase
      .from('budget_items').update({ spent_amount: newSpent }).eq('id', item.id)

    // 5. Undo the linked debt repayment / goal contribution recorded with
    // this budget payment, so reverting here reverts everywhere.
    if (item.debt_id) {
      const { data: repayments } = await supabase
        .from('debt_repayments')
        .select('*')
        .eq('debt_id', item.debt_id)
        .order('created_at', { ascending: false })
        .limit(1)
      const latest = repayments?.[0]
      if (latest && latest.amount === payment.amount) {
        await supabase.from('debt_repayments').delete().eq('id', latest.id)
        const { data: debtRow } = await supabase.from('debts').select('*').eq('id', item.debt_id).single()
        if (debtRow) {
          const remaining = Math.max(0, (debtRow.amount_repaid || 0) - payment.amount)
          await supabase
            .from('debts')
            .update({ amount_repaid: remaining, status: remaining >= debtRow.amount ? 'fully_paid' : 'active' })
            .eq('id', item.debt_id)
        }
      }
    } else if (item.savings_goal_id) {
      const { data: contribs } = await supabase
        .from('savings_contributions')
        .select('*')
        .eq('savings_goal_id', item.savings_goal_id)
        .eq('transaction_id', payment.transaction_id ?? '')
        .limit(1)
      const match = contribs?.[0]
      if (match) {
        await supabase.from('savings_contributions').delete().eq('id', match.id)
        const { data: goalRow } = await supabase.from('savings_goals').select('*').eq('id', item.savings_goal_id).single()
        if (goalRow) {
          const current = Math.max(0, (goalRow.current_amount || 0) - payment.amount)
          await supabase
            .from('savings_goals')
            .update({ current_amount: current, status: current >= goalRow.target_amount && goalRow.target_amount > 0 ? 'completed' : 'active' })
            .eq('id', item.savings_goal_id)
        }
      }
    }

    setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, spent_amount: newSpent } : i)))
    setAccounts((prev) => prev.map((a) => (a.id === payment.account_id ? { ...a, balance: a.balance + payment.amount } : a)))
    setItemPayments((prev) => ({ ...prev, [item.id]: (prev[item.id] || []).filter((p) => p.id !== payment.id) }))
    void fetchData({ silent: true })
  }

  const getItemName = (item: BudgetItem) => {
    if (item.debt_id) {
      const debt = debts.find((d) => d.id === item.debt_id)
      if (debt) return debt.lender_name
    }
    if (item.savings_goal_id) {
      const goal = savingsGoals.find((g) => g.id === item.savings_goal_id)
      if (goal) return goal.name
    }
    if (item.category) return item.category.name
    if (item.custom_name) return item.custom_name
    return 'Uncategorized'
  }

  const totalBudgeted = budgetItems.reduce((sum, item) => sum + item.budgeted_amount, 0)
  const totalSpent = budgetItems.reduce((sum, item) => sum + item.spent_amount, 0)
  const variance = totalBudgeted - totalSpent
  const itemNameOptions = itemNames

  const obligationPaidTotal = (id: string) => (obligationPayments[id] || []).reduce((sum, p) => sum + p.amount, 0)
  const obligationRemaining = (o: ExternalObligation) => Math.max(o.amount - obligationPaidTotal(o.id), 0)
  const outstandingObligations = externalObligations
    .filter((o) => o.status !== 'paid' && o.status !== 'waived')
    .reduce((sum, o) => sum + obligationRemaining(o), 0)
  const payingObligationRow = externalObligations.find((o) => o.id === payingObligation)
  const showObligationPaymentsRow = externalObligations.find((o) => o.id === showObligationPayments)

  const payingItemRow = budgetItems.find((i) => i.id === payingItem)
  const editingRow = budgetItems.find((i) => i.id === editingItem)

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header with month navigator */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text">Budget</h1>
            <p className="text-sm text-text-muted">Manage your monthly budget</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrentMonth(previousMonth(currentMonth))} className="rounded-lg p-2 text-text-muted hover:bg-surface-alt cursor-pointer">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="min-w-[140px] text-center text-sm font-medium text-text">{getMonthLabel(currentMonth)}</span>
            <button onClick={() => setCurrentMonth(nextMonth(currentMonth))} className="rounded-lg p-2 text-text-muted hover:bg-surface-alt cursor-pointer">
              <ChevronRight className="h-5 w-5" />
            </button>
            {currentMonth !== getCurrentMonth() && (
              <button onClick={() => setCurrentMonth(getCurrentMonth())} className="ml-2 rounded-lg bg-cta/10 px-3 py-1.5 text-xs font-medium text-cta hover:bg-cta/20 cursor-pointer">
                Today
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-cta border-t-transparent" />
          </div>
        ) : (
          <>
            {/* Summary cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="stat-card">
                <p className="stat-label">Total budgeted</p>
                <p className="stat-value">{formatCurrency(totalBudgeted)}</p>
              </div>
              <div className="stat-card">
                <p className="stat-label">Total spent (actual)</p>
                <p className="stat-value">{formatCurrency(totalSpent)}</p>
              </div>
              <div className="stat-card">
                <p className="stat-label">{variance >= 0 ? 'Remaining' : 'Over budget'}</p>
                <p className={`stat-value ${variance >= 0 ? 'text-success' : 'text-danger'}`}>
                  {formatCurrency(Math.abs(variance))}
                </p>
              </div>
              <div className="stat-card">
                <p className="stat-label">External obligations</p>
                <p className="stat-value">{formatCurrency(outstandingObligations)}</p>
              </div>
            </div>

            {household && (
              <AllocationPlanCard
                householdId={household.id}
                month={currentMonth}
                receivedIncome={monthOverview.receivedIncome}
                expectedIncome={monthOverview.expectedIncome}
                compact
                hideWhenEmpty
              />
            )}

            {/* Month overview: plan vs actual */}
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text">Month overview</h2>
                <Link to="/planned" className="text-xs font-medium text-cta hover:text-cta-light">
                  View planned expenses
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-surface-alt p-3">
                  <p className="text-xs font-medium text-text-muted uppercase tracking-wide">Money coming in</p>
                  <p className="mt-1 text-sm tabular-nums text-text">
                    <span className="font-semibold text-success">{formatCurrency(monthOverview.receivedIncome)}</span> received
                  </p>
                  <p className="text-xs text-text-muted">
                    + {formatCurrency(monthOverview.expectedIncome)} still expected
                  </p>
                </div>
                <div className="rounded-lg bg-surface-alt p-3">
                  <p className="text-xs font-medium text-text-muted uppercase tracking-wide">Monthly budget</p>
                  <p className="mt-1 text-sm tabular-nums text-text">
                    <span className="font-semibold text-text">{formatCurrency(totalSpent)}</span> spent
                  </p>
                  <p className="text-xs text-text-muted">
                    of {formatCurrency(totalBudgeted)} planned
                  </p>
                </div>
                <div className="rounded-lg bg-surface-alt p-3">
                  <p className="text-xs font-medium text-text-muted uppercase tracking-wide">Planned expenses</p>
                  <p className="mt-1 text-sm tabular-nums text-text">
                    <span className="font-semibold text-cta">{formatCurrency(monthOverview.plannedTotal)}</span> upcoming
                  </p>
                  <p className="text-xs text-text-muted">
                    {monthOverview.plannedCount} planned item{monthOverview.plannedCount !== 1 ? 's' : ''} this month
                  </p>
                </div>
              </div>
            </div>

            {/* Item names — reusable names for budget items (not percentage categories) */}
            <div className="card">
              <button onClick={() => setShowCategories(!showCategories)} className="flex w-full items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-accent" />
                  <span className="text-sm font-semibold text-text">Item names ({itemNames.length})</span>
                </div>
                <Settings className={`h-4 w-4 text-text-muted transition-transform duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${showCategories ? 'rotate-90' : ''}`} />
              </button>
              {showCategories && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs leading-relaxed text-text-muted">
                    These are item names — the details inside your percentage categories (for example Internet,
                    Transport, Food stuff). They are not the percentage categories themselves.
                  </p>
                  {itemNames.map((cat) => (
                    <div key={cat.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-text">{cat.name}</span>
                      <div className="flex gap-1">
                        <IconButton icon={Pencil} label="Edit item name" onClick={() => { setEditingCategory(cat.id); setCatForm({ name: cat.name }) }} />
                        <IconButton icon={Trash2} label="Delete item name" variant="danger" onClick={() => handleDeleteItemName(cat.id)} />
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-4">
                    <button onClick={() => { setAddingCategory(true); setCatForm({ name: '' }) }} className="flex items-center gap-2 text-sm text-cta hover:text-cta-light cursor-pointer">
                      <Plus className="h-4 w-4" />Add item name
                    </button>
                    <button onClick={() => void addSuggestedItemNames()} className="flex items-center gap-2 text-sm text-text-muted hover:text-text cursor-pointer">
                      <Tag className="h-4 w-4" />Add suggested item names
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Item name add / edit */}
            <Modal
              open={addingCategory || !!editingCategory}
              title={editingCategory ? 'Edit item name' : 'Add item name'}
              description="Item names label the details inside your percentage categories, so reports stay readable."
              onClose={() => { setAddingCategory(false); setEditingCategory(null); setCatForm({ name: '' }) }}
              footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button onClick={() => { setAddingCategory(false); setEditingCategory(null); setCatForm({ name: '' }) }} className="btn-secondary">Cancel</button>
                  <button
                    onClick={() => (editingCategory ? handleUpdateItemName(editingCategory) : handleAddItemName())}
                    disabled={catSaving || !catForm.name.trim()}
                    className="btn-primary"
                  >
                    {catSaving ? 'Saving...' : editingCategory ? 'Update item name' : 'Add item name'}
                  </button>
                </div>
              }
            >
              <div>
                <label htmlFor="cat-name" className="label">Item name</label>
                <input
                  id="cat-name"
                  type="text"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && catForm.name.trim()) {
                      e.preventDefault()
                      if (editingCategory) void handleUpdateItemName(editingCategory)
                      else void handleAddItemName()
                    }
                  }}
                  className="input-field"
                  placeholder="e.g. Internet"
                  autoFocus
                />
              </div>
            </Modal>

            {/* Add budget item form */}
            <Modal
              open={addingItem}
              title="Add budget item"
              description="Plan how much this month should go to a percentage category, item name, or one-off item."
              onClose={() => setAddingItem(false)}
              size="lg"
              footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button onClick={() => setAddingItem(false)} className="btn-secondary">Cancel</button>
                  <button onClick={handleAddItem} disabled={saving || (addForm.link === '' && addForm.mode === 'category' && !addForm.category_id) || (addForm.link === '' && addForm.mode === 'custom' && !addForm.custom_name.trim()) || (addForm.link !== '' && !addForm.link_id) || (!addForm.use_percent && !addForm.budgeted_amount)} className="btn-primary">{saving ? 'Saving...' : 'Add item'}</button>
                </div>
              }
            >
              <div>
                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="add-group" className="label">Budget category (optional)</label>
                    <select id="add-group" value={addForm.group_id} onChange={(e) => setAddForm({ ...addForm, group_id: e.target.value })} className="input-field">
                      <option value="">Ungrouped</option>
                      {budgetGroupsState.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}{g.percent !== null && g.percent !== undefined ? ` — ${Math.round(Number(g.percent) * 10) / 10}% of income` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="add-link" className="label">Linked record (optional)</label>
                    <select
                      id="add-link"
                      value={addForm.link === '' ? '' : `${addForm.link}:${addForm.link_id}`}
                      onChange={(e) => {
                        const [kind, id] = e.target.value.split(':')
                        setAddForm({ ...addForm, link: (kind as '' | 'debt' | 'goal') || ('' as ''), link_id: id || '' })
                      }}
                      className="input-field"
                    >
                      <option value="">None — plain budget item</option>
                      <optgroup label="Paying a debt">
                        {debts.map((d) => (
                          <option key={d.id} value={`debt:${d.id}`}>{d.lender_name} — {formatCurrency(Math.max(d.amount - (d.amount_repaid || 0), 0))} left</option>
                        ))}
                      </optgroup>
                      <optgroup label="Saving toward a goal">
                        <option value="goal:new">＋ New savings goal from this item…</option>
                        {savingsGoals.map((g) => (
                          <option key={g.id} value={`goal:${g.id}`}>{g.name} — {formatCurrency(g.current_amount)} of {formatCurrency(g.target_amount)}</option>
                        ))}
                      </optgroup>
                    </select>
                    <p className="mt-1 text-xs text-text-muted">Linked payments also record on the loan or goal itself. Pick “New savings goal…” to create the goal right here — it will appear on the Savings page instantly.</p>
                  </div>
                </div>
                <div className="flex gap-2 mb-4">
                  <button onClick={() => setAddForm({ ...addForm, mode: 'category', category_id: '', custom_name: '', link: '', link_id: '' })} className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${addForm.mode === 'category' ? 'bg-cta text-white' : 'bg-surface-alt text-text-muted'}`}>Use item name</button>
                  <button onClick={() => setAddForm({ ...addForm, mode: 'custom', category_id: '', custom_name: '', link: '', link_id: '' })} className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${addForm.mode === 'custom' ? 'bg-cta text-white' : 'bg-surface-alt text-text-muted'}`}>Custom / one-off</button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {addForm.mode === 'category' ? (
                    <div>
                      <label htmlFor="add-category" className="label">Item name</label>
                      <select id="add-category" value={addForm.category_id} onChange={(e) => setAddForm({ ...addForm, category_id: e.target.value })} className="input-field">
                        <option value="">Select item name</option>
                        {itemNameOptions.map((cat) => (<option key={cat.id} value={cat.id}>{cat.name}</option>))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="add-custom-name" className="label">Item name</label>
                      <input id="add-custom-name" type="text" value={addForm.custom_name} onChange={(e) => setAddForm({ ...addForm, custom_name: e.target.value })} className="input-field" placeholder="e.g. Birthday gift" />
                    </div>
                  )}
                  {addForm.use_percent ? (
                    <div>
                      <label htmlFor="add-percent" className="label">Percent of income</label>
                      <input id="add-percent" type="number" min="0" max="100" step="0.01" value={addForm.percent} onChange={(e) => setAddForm({ ...addForm, percent: e.target.value })} className="input-field" placeholder="0" />
                      <p className="mt-1 text-xs text-text-muted">Budgeted = available income × percent. Available this month: {formatCurrency(availableIncome)}.</p>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="add-amount" className="label">Budgeted amount (₦)</label>
                      <input id="add-amount" type="number" value={addForm.budgeted_amount} onChange={(e) => setAddForm({ ...addForm, budgeted_amount: e.target.value })} className="input-field" placeholder="0" />
                    </div>
                  )}
                  <div className="flex items-end gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={addForm.is_recurring} onChange={(e) => setAddForm({ ...addForm, is_recurring: e.target.checked })} className="h-4 w-4 rounded border-border text-cta focus:ring-cta" />
                      <span className="text-sm text-text">Recurring monthly</span>
                    </label>
                  </div>
                </div>
                <label className="mt-4 flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={addForm.use_percent} onChange={(e) => setAddForm({ ...addForm, use_percent: e.target.checked })} className="h-4 w-4 rounded border-border text-cta focus:ring-cta" />
                  <span className="text-sm text-text">Use percentage of income instead of fixed amount</span>
                </label>
              </div>
            </Modal>

            {/* Edit budget item */}
            <Modal
              open={!!editingItem}
              title="Edit budget item"
              description={editingRow ? `Planned amount for ${getItemName(editingRow)}` : undefined}
              onClose={() => setEditingItem(null)}
              footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button onClick={() => setEditingItem(null)} className="btn-secondary">Cancel</button>
                  <button onClick={() => editingItem && handleUpdateItem(editingItem)} disabled={saving} className="btn-primary">
                    {saving ? 'Saving...' : 'Update item'}
                  </button>
                </div>
              }
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="edit-group" className="label">Percentage category</label>
                  <select id="edit-group" value={editForm.group_id} onChange={(e) => setEditForm({ ...editForm, group_id: e.target.value })} className="input-field">
                    <option value="">Ungrouped — not in a percentage category</option>
                    {budgetGroupsState
                      .filter((g) => g.name.toLowerCase() !== 'ungrouped')
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}{g.percent !== null && g.percent !== undefined ? ` — ${Math.round(Number(g.percent) * 10) / 10}% of income` : ''}
                        </option>
                      ))}
                  </select>
                </div>
                {editForm.use_percent ? (
                  <div>
                    <label htmlFor="edit-percent" className="label">Percent of income</label>
                    <input
                      id="edit-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      inputMode="decimal"
                      value={editForm.percent}
                      onChange={(e) => setEditForm({ ...editForm, percent: e.target.value })}
                      className="input-field"
                      placeholder="0"
                      autoFocus
                    />
                    <p className="mt-1 text-xs text-text-muted">Budgeted = available income × percent. Available this month: {formatCurrency(availableIncome)}.</p>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="edit-budget-amount" className="label">Planned amount</label>
                    <input
                      id="edit-budget-amount"
                      type="number"
                      inputMode="decimal"
                      value={editForm.budgeted_amount}
                      onChange={(e) => setEditForm({ ...editForm, budgeted_amount: e.target.value })}
                      className="input-field"
                      placeholder="0"
                      autoFocus
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editForm.is_recurring} onChange={(e) => setEditForm({ ...editForm, is_recurring: e.target.checked })} className="h-4 w-4 rounded border-border text-cta focus:ring-cta" />
                  <span className="text-sm text-text">Recurs every month</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editForm.use_percent} onChange={(e) => setEditForm({ ...editForm, use_percent: e.target.checked })} className="h-4 w-4 rounded border-border text-cta focus:ring-cta" />
                  <span className="text-sm text-text">Use percentage of income instead of fixed amount</span>
                </label>
              </div>
            </Modal>

            {/* Payment form */}
            <Modal
              open={!!payingItem}
              title={payingItemRow ? `Record payment — ${getItemName(payingItemRow)}` : 'Record payment'}
              description="Money paid against this budget item. It is deducted from the account you choose."
              onClose={() => setPayingItem(null)}
              size="lg"
              footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button onClick={() => setPayingItem(null)} className="btn-secondary">Cancel</button>
                  <button onClick={() => { const item = budgetItems.find((i) => i.id === payingItem); if (item) handleRecordPayment(item) }} disabled={paying || !payForm.amount || !payForm.account_id} className="btn-primary">{paying ? 'Saving...' : 'Record payment'}</button>
                </div>
              }
            >
              <div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pay-amount" className="label">Amount paid (₦)</label>
                    <input id="pay-amount" type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="input-field" placeholder="0" autoFocus />
                  </div>
                  <div>
                    <label htmlFor="pay-date" className="label">Date</label>
                    <input id="pay-date" type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} className="input-field" />
                  </div>
                  <div>
                    <label htmlFor="pay-account" className="label">Pay from account</label>
                    <select id="pay-account" value={payForm.account_id} onChange={(e) => setPayForm({ ...payForm, account_id: e.target.value })} className="input-field">
                      <option value="">Select account</option>
                      {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pay-notes" className="label">Notes (optional)</label>
                    <input id="pay-notes" type="text" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="input-field" placeholder="e.g. First payment" />
                  </div>
                </div>
              </div>
            </Modal>

            {/* New percentage category */}
            <form
              className="card flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void handleCreateGroup()
              }}
            >
              <div className="min-w-[12rem] flex-1">
                <label htmlFor="new-group-name" className="label">New percentage category</label>
                <input id="new-group-name" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} className="input-field" placeholder="e.g. Essentials, Fun, Investment…" />
              </div>
              <div className="w-36">
                <label htmlFor="new-group-percent" className="label">Share (%)</label>
                <input id="new-group-percent" type="number" min={0} max={100} step="0.01" inputMode="decimal" value={newGroupPercent} onChange={(e) => setNewGroupPercent(e.target.value)} className="input-field" placeholder="55" />
              </div>
              <button type="submit" disabled={savingGroup || !newGroupName.trim()} className="btn-secondary">
                <Plus className="h-4 w-4" />Add percentage category
              </button>
              <p className="w-full text-xs text-text-muted">
                Percentage categories are shares of the month. Items inside them name the details — which debt, which goal, what the fun money is for. Use “Move to” on any item to file it into a category.
              </p>
            </form>

            {/* Budget items, grouped by percentage category */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text">Budget by percentage category</h2>
                {!addingItem && <button onClick={() => setAddingItem(true)} className="btn-primary text-sm"><Plus className="h-4 w-4" />Add item</button>}
              </div>

              <BudgetGroups
                budgetId={budget?.id ?? null}
                groups={budgetGroupsState}
                items={budgetItems}
                debts={debts}
                goals={savingsGoals}
                availableIncome={availableIncome}
                onChanged={() => void fetchData({ silent: true })}
                onAddItem={(groupId) => {
                  setAddForm({ mode: 'custom', category_id: '', custom_name: '', budgeted_amount: '', is_recurring: false, use_percent: false, percent: '', group_id: groupId, link: '', link_id: '' })
                  setAddingItem(true)
                }}
                onEditItem={(item) => {
                  setEditingItem(item.id)
                  setEditForm({ budgeted_amount: String(item.budgeted_amount), is_recurring: item.is_recurring, use_percent: !!item.percent_of_income, percent: item.percent_of_income ? String(item.percent_of_income) : '', group_id: item.group_id ?? '' })
                }}
                onDeleteItem={(item) => void handleDeleteItem(item.id)}
                onPayItem={(item) => {
                  setPayingItem(item.id)
                  setPayForm({ amount: '', date: new Date().toISOString().split('T')[0], account_id: '', notes: '' })
                }}
                onMoveItem={(item, groupId) => {
                  const previous = item.group_id ?? null
                  setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, group_id: groupId } : i)))
                  void (async () => {
                    const { error } = await supabase.from('budget_items').update({ group_id: groupId }).eq('id', item.id)
                    if (error) {
                      setBudgetItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, group_id: previous } : i)))
                    }
                  })()
                }}
                onToggleHistory={(item) => setShowPayments(showPayments === item.id ? null : item.id)}
                renderHistory={(item) => {
                  if (showPayments !== item.id) return null
                  const payments = itemPayments[item.id] || []
                  return (
                    <div className="border-b border-border bg-surface-alt/40 px-4 py-2.5">
                      <p className="mb-1 text-xs font-medium text-text-muted">Payment history</p>
                      {payments.length === 0 ? (
                        <p className="text-xs text-text-muted">No payments recorded yet</p>
                      ) : (
                        <div className="space-y-1">
                          {payments.map((pay) => (
                            <div key={pay.id} className="flex items-center justify-between text-xs">
                              <span className="text-text-muted">
                                {pay.date} • {formatCurrency(pay.amount)}
                                {(pay.account as { name?: string } | undefined)?.name ? ` from ${(pay.account as { name?: string }).name}` : ''}
                                {pay.notes ? ` • ${pay.notes}` : ''}
                              </span>
                              <IconButton
                                icon={Trash2}
                                label="Revert this payment"
                                variant="danger"
                                size="md"
                                className="h-8 w-8"
                                onClick={() => void handleRevertPayment(pay, item)}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                }}
              />
            </div>

            {/* External obligations (family support, counterparties, staff, ajo/cooperatives, diaspora funders) */}
            <div className="card">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-text">External obligations</h2>
                  <p className="text-xs text-text-muted">
                    {externalObligations.length === 0
                      ? 'Track money that leaves the household for family, staff, ajo pools or counterparties.'
                      : outstandingObligations > 0
                        ? `${formatCurrency(outstandingObligations)} still outstanding`
                        : 'All obligations are settled or waived.'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (showObligations) {
                      setShowObligations(false)
                      setEditingObligation(null)
                    } else {
                      setEditingObligation(null)
                      setObligationForm({ person_name: '', relationship: 'family', obligation_type: 'family_support', amount: '', due_date: '', notes: '' })
                      setShowObligations(true)
                    }
                  }}
                  className="flex items-center gap-2 text-sm text-cta hover:text-cta-light cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {showObligations ? 'Close' : 'Add obligation'}
                </button>
              </div>

              {showObligations && (
                <div className="mb-4 rounded-lg border border-border p-4">
                  <p className="mb-3 text-sm font-medium text-text">{editingObligation ? 'Edit obligation' : 'New external obligation'}</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={obligationForm.person_name}
                      onChange={(e) => setObligationForm({ ...obligationForm, person_name: e.target.value })}
                      placeholder="Person or counterparty"
                      aria-label="Person or counterparty"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-cta"
                    />
                    <select
                      value={obligationForm.relationship}
                      onChange={(e) => setObligationForm({ ...obligationForm, relationship: e.target.value })}
                      aria-label="Relationship"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-cta"
                    >
                      <option value="family">Family</option>
                      <option value="friend">Friend</option>
                      <option value="relative">Relative</option>
                      <option value="staff">Staff</option>
                      <option value="partner">Partner</option>
                      <option value="other">Other</option>
                    </select>
                    <select
                      value={obligationForm.obligation_type}
                      onChange={(e) => setObligationForm({ ...obligationForm, obligation_type: e.target.value })}
                      aria-label="Obligation type"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-cta"
                    >
                      <option value="family_support">Family support</option>
                      <option value="staff_wage">Staff wage / stipend</option>
                      <option value="savings_pool">Savings pool / ajo / esusu</option>
                      <option value="diaspora_fund">Diaspora fund</option>
                      <option value="counterparty">Counterparty (landlord, school, etc.)</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={obligationForm.amount}
                      onChange={(e) => setObligationForm({ ...obligationForm, amount: e.target.value })}
                      placeholder="Amount"
                      aria-label="Amount"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-cta"
                    />
                    <input
                      type="date"
                      value={obligationForm.due_date}
                      onChange={(e) => setObligationForm({ ...obligationForm, due_date: e.target.value })}
                      aria-label="Due date"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-cta"
                    />
                    <input
                      value={obligationForm.notes}
                      onChange={(e) => setObligationForm({ ...obligationForm, notes: e.target.value })}
                      placeholder="Notes (optional)"
                      aria-label="Notes"
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-cta sm:col-span-2"
                    />
                  </div>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      onClick={() => {
                        setShowObligations(false)
                        setEditingObligation(null)
                        setObligationForm({ person_name: '', relationship: 'family', obligation_type: 'family_support', amount: '', due_date: '', notes: '' })
                      }}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => void handleSaveObligation()}
                      disabled={savingObligation || !obligationForm.person_name.trim() || (parseInt(obligationForm.amount) || 0) <= 0}
                      className="btn-primary"
                    >
                      {savingObligation ? 'Saving...' : editingObligation ? 'Save changes' : 'Save obligation'}
                    </button>
                  </div>
                </div>
              )}

              {externalObligations.length === 0 ? (
                <p className="text-sm text-text-muted">
                  No external obligations tracked yet. Family support, staff wages, ajo/susu pools, diaspora funders and counterparties can be managed here.
                </p>
              ) : (
                <div className="space-y-2">
                  {externalObligations.map((o) => {
                    const paid = obligationPaidTotal(o.id)
                    const remaining = obligationRemaining(o)
                    const paymentCount = obligationPayments[o.id]?.length || 0
                    const isOverdue = o.status === 'scheduled' && !!o.due_date && o.due_date < new Date().toISOString().split('T')[0]
                    const displayStatus = o.status === 'waived' ? 'waived' : remaining <= 0 ? 'paid' : isOverdue ? 'overdue' : o.status
                    return (
                      <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Users className="h-4 w-4 text-text-muted" />
                          <span className="text-sm font-medium text-text">{o.person_name}</span>
                          <span className="text-xs text-text-muted">· {relationshipLabel(o.relationship)}</span>
                          <span className="rounded bg-surface-alt px-1.5 py-0.5 text-[10px] text-text-muted">{obligationTypeLabel(o.obligation_type)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium tabular-nums text-text">{formatCurrency(o.amount)}</span>
                          {paid > 0 ? <span className="text-xs tabular-nums text-success">paid {formatCurrency(paid)}</span> : null}
                          {remaining > 0 && o.status !== 'waived' ? (
                            <span className="text-xs tabular-nums text-text-muted">· {formatCurrency(remaining)} left</span>
                          ) : null}
                          {o.due_date ? <span className="text-xs text-text-muted">due {o.due_date}</span> : null}
                          <span className={`badge ${displayStatus === 'paid' ? 'badge-success' : displayStatus === 'waived' ? 'badge-neutral' : displayStatus === 'overdue' ? 'badge-danger' : 'badge-warning'}`}>{displayStatus}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {o.status !== 'paid' && o.status !== 'waived' && remaining > 0 && (
                            <IconButton icon={Wallet} label="Pay obligation" onClick={() => { setPayingObligation(o.id); setObligationPayForm({ amount: String(remaining), date: new Date().toISOString().split('T')[0], account_id: '', notes: '' }) }} />
                          )}
                          <IconButton icon={Pencil} label="Edit obligation" onClick={() => {
                            setEditingObligation(o.id)
                            setObligationForm({
                              person_name: o.person_name,
                              relationship: o.relationship,
                              obligation_type: o.obligation_type,
                              amount: String(o.amount),
                              due_date: o.due_date || '',
                              notes: o.notes || '',
                            })
                            setShowObligations(true)
                          }} />
                          <IconButton icon={History} label={paymentCount > 0 ? `Payment history (${paymentCount})` : 'Payment history'} onClick={() => setShowObligationPayments(o.id)} />
                          {displayStatus !== 'waived' && displayStatus !== 'paid' && (
                            <IconButton icon={Ban} label="Mark obligation as waived" onClick={() => handleUpdateObligationStatus(o.id, 'waived')} />
                          )}
                          <IconButton icon={Trash2} label="Delete obligation" variant="danger" onClick={() => handleDeleteObligation(o.id)} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Pay obligation modal */}
            <Modal
              open={!!payingObligation}
              title={payingObligationRow ? `Pay obligation — ${payingObligationRow.person_name}` : 'Pay obligation'}
              description="This records a real expense and deducts from the chosen account. A partial payment keeps the obligation open until the full amount is covered."
              onClose={() => setPayingObligation(null)}
              size="lg"
              footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button onClick={() => setPayingObligation(null)} className="btn-secondary">Cancel</button>
                  <button
                    onClick={() => {
                      if (payingObligationRow) void handlePayObligation(payingObligationRow)
                    }}
                    disabled={payingObligationSaving || !obligationPayForm.amount || !obligationPayForm.account_id}
                    className="btn-primary"
                  >
                    {payingObligationSaving ? 'Saving...' : 'Record payment'}
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ob-pay-amount" className="label">Amount (₦)</label>
                  <input
                    id="ob-pay-amount"
                    type="number"
                    min={1}
                    max={payingObligationRow ? obligationRemaining(payingObligationRow) : undefined}
                    value={obligationPayForm.amount}
                    onChange={(e) => setObligationPayForm({ ...obligationPayForm, amount: e.target.value })}
                    className="input-field"
                    placeholder="0"
                    autoFocus
                  />
                  {payingObligationRow ? (
                    <p className="mt-1 text-xs text-text-muted">
                      {formatCurrency(obligationRemaining(payingObligationRow))} outstanding
                    </p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="ob-pay-date" className="label">Date</label>
                  <input id="ob-pay-date" type="date" value={obligationPayForm.date} onChange={(e) => setObligationPayForm({ ...obligationPayForm, date: e.target.value })} className="input-field" />
                </div>
                <div>
                  <label htmlFor="ob-pay-account" className="label">Pay from account</label>
                  <select id="ob-pay-account" value={obligationPayForm.account_id} onChange={(e) => setObligationPayForm({ ...obligationPayForm, account_id: e.target.value })} className="input-field">
                    <option value="">Select account</option>
                    {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-pay-notes" className="label">Notes (optional)</label>
                  <input id="ob-pay-notes" type="text" value={obligationPayForm.notes} onChange={(e) => setObligationPayForm({ ...obligationPayForm, notes: e.target.value })} className="input-field" placeholder="e.g. Jan support" />
                </div>
              </div>
            </Modal>

            {/* Obligation payment history */}
            <Modal
              open={!!showObligationPayments}
              title={showObligationPaymentsRow ? `Payments — ${showObligationPaymentsRow.person_name}` : 'Obligation payments'}
              description="Payments recorded against this obligation. Reverting a payment returns the money to the account and removes the linked expense."
              onClose={() => setShowObligationPayments(null)}
              size="lg"
              footer={
                <div className="flex justify-end">
                  <button onClick={() => setShowObligationPayments(null)} className="btn-secondary">Close</button>
                </div>
              }
            >
              {showObligationPaymentsRow && (obligationPayments[showObligationPaymentsRow.id]?.length || 0) > 0 ? (
                <div className="space-y-2">
                  {(obligationPayments[showObligationPaymentsRow.id] || []).map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                      <div className="text-sm">
                        <span className="font-medium tabular-nums text-text">{formatCurrency(p.amount)}</span>
                        <span className="text-text-muted"> · {p.date}</span>
                        {p.notes ? <span className="text-text-muted"> · {p.notes}</span> : null}
                      </div>
                      <IconButton
                        icon={Trash2}
                        label="Revert this payment"
                        variant="danger"
                        onClick={() => void handleRevertObligationPayment(p, showObligationPaymentsRow)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-text-muted">No payments recorded yet.</p>
              )}
            </Modal>
          </>
        )}
      </div>
    </Layout>
  )
}
