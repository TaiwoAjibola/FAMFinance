import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { formatCurrency, getCurrentMonth } from '@/lib/utils'
import { Layout } from '@/components/layout/Layout'
import { IconButton } from '@/components/ui/IconButton'
import { useFinanceActions } from '@/contexts/FinanceActionsContext'
import { CategoryPicker } from '@/components/ui/CategoryPicker'
import { Modal, ModalFormFooter } from '@/components/ui/Modal'
import { AllocationPlanCard } from '@/components/finance/AllocationPlanCard'
import { recordTransaction } from '@/lib/transactions'
import { useDraft, clearDraft } from '@/lib/draft'
import {
  Plus,
  ArrowDownCircle,
  Pencil,
  Trash2,
  Check,
  Clock,
  X,
  Wallet,
  History,
  Ban,
  AlertCircle,
  Gift,
} from 'lucide-react'
import type { Account, Category, Transaction } from '@/types'
import { useDialog } from '@/components/ui/Dialog'

type IncomeStatus = 'expected' | 'partially_received' | 'received' | 'cancelled'

export function IncomePage() {
  const { user } = useAuth()
  const { alert: dialogAlert, confirm: dialogConfirm } = useDialog()
  const { household } = useHousehold()
  const { version } = useFinanceActions()
  const [incomes, setIncomes] = useState<Transaction[]>([])
  const [receipts, setReceipts] = useState<Transaction[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingIncome, setEditingIncome] = useState<Transaction | null>(null)
  const [form, setForm] = useState({
    amount: '',
    description: '',
    account_id: '',
    category_id: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  })
  const [saving, setSaving] = useState(false)

  // Receive-payment flow (supports partial receipts)
  const [receivingIncome, setReceivingIncome] = useState<Transaction | null>(null)
  const [receiveForm, setReceiveForm] = useState({ amount: '', account_id: '', date: new Date().toISOString().split('T')[0], notes: '' })
  const [receiving, setReceiving] = useState(false)

  // Payment history viewer
  const [showHistoryFor, setShowHistoryFor] = useState<string | null>(null)

  // Extra cash: money that came in but is not regular income.
  const [showExtraForm, setShowExtraForm] = useState(false)
  const [extraForm, setExtraForm] = useState({
    amount: '',
    source: '',
    account_id: '',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  })
  const [savingExtra, setSavingExtra] = useState(false)
  useDraft(household?.id, 'income-form', form, setForm, showForm)
  useDraft(household?.id, 'income-receive-form', receiveForm, setReceiveForm, !!receivingIncome)
  useDraft(household?.id, 'income-extra-form', extraForm, setExtraForm, showExtraForm)

  const currentMonth = getCurrentMonth()

  useEffect(() => {
    if (!household) return
    fetchData()
  }, [household, version])

  const fetchData = async (opts?: { silent?: boolean }) => {
    if (!household) return
    if (!opts?.silent) setLoading(true)

    const [incomeRes, accountRes, catRes] = await Promise.all([
      supabase
        .from('transactions')
        .select('*')
        .eq('household_id', household.id)
        .eq('type', 'income')
        .gte('date', household.checkpoint_month ? `${household.checkpoint_month}-01` : '0001-01-01')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('accounts')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_active', true),
      supabase
        .from('categories')
        .select('*')
        .eq('household_id', household.id)
        .eq('type', 'income'),
    ])

    const all = incomeRes.data || []
    // Receipts are linked to their expected-income parent via parent_income_id
    const linked = all.filter((t) => t.parent_income_id)
    const parents = all.filter((t) => !t.parent_income_id)
    setIncomes(parents)
    setReceipts(linked)
    setAccounts(accountRes.data || [])
    setCategories(catRes.data || [])
    setLoading(false)
  }

  // Add expected income (no account/balance change until money arrives)
  const createCategory = async (name: string, kind: 'income' | 'expense') => {
    if (!household) return
    const maxOrder = categories.reduce((max, c) => Math.max(max, c.sort_order), -1)
    const { data } = await supabase
      .from('categories')
      .insert({ household_id: household.id, name, type: kind, sort_order: maxOrder + 1 })
      .select()
      .single()
    if (data) {
      setCategories((prev) => [...prev, data as Category])
      setForm((f) => ({ ...f, category_id: (data as Category).id }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!household || !user) return
    setSaving(true)

    const amount = parseInt(form.amount) || 0
    if (amount <= 0) {
      await dialogAlert('Enter an expected amount greater than zero.')
      setSaving(false)
      return
    }
    if (!form.description.trim()) {
      await dialogAlert('Give this expected income a description (for example: Monthly salary).')
      setSaving(false)
      return
    }

    if (editingIncome) {
      const received = editingIncome.received_amount || 0
      const patch = {
        amount,
        received_amount: Math.min(received, amount),
        description: form.description,
        category_id: form.category_id || null,
        date: form.date,
        notes: form.notes || null,
      }
      const { data: updated, error } = await supabase
        .from('transactions')
        .update(patch)
        .eq('id', editingIncome.id)
        .select('*')
        .single()
      if (error) await dialogAlert('Error: ' + error.message)
      else if (updated) setIncomes((prev) => prev.map((i) => (i.id === editingIncome.id ? (updated as Transaction) : i)))
    } else {
      const { data: created, error } = await supabase.from('transactions').insert({
        household_id: household.id,
        // Expected income is a plan, not money in an account yet: account
        // stays null until a receipt records where it landed (migration 025
        // makes the column nullable for exactly this).
        account_id: form.account_id || null,
        category_id: form.category_id || null,
        type: 'income',
        amount,
        received_amount: 0,
        description: form.description,
        date: form.date,
        notes: form.notes || null,
        status: 'expected',
        created_by: user.id,
      }).select('*').single()
      if (error || !created) {
        await dialogAlert('Error saving income: ' + (error?.message ?? 'Could not save.'))
        setSaving(false)
        return
      }
      setIncomes((prev) => [created as Transaction, ...prev])
    }

    setForm({ amount: '', description: '', account_id: '', category_id: '', date: new Date().toISOString().split('T')[0], notes: '' })
    if (household) clearDraft(household.id, 'income-form')
    setShowForm(false)
    setEditingIncome(null)
    setSaving(false)
  }

  // Record a receipt — full or partial — against an expected income.
  // Only the amount actually received enters the account.
  const handleReceive = async () => {
    if (!receivingIncome || !user) return
    const amount = parseInt(receiveForm.amount) || 0
    if (amount <= 0 || !receiveForm.account_id) return

    const receivedSoFar = receivingIncome.received_amount || 0
    const outstanding = receivingIncome.amount - receivedSoFar
    if (amount > outstanding) {
      await dialogAlert(`Only ${formatCurrency(outstanding)} is still outstanding on this income.`)
      return
    }

    setReceiving(true)

    // 1. Create the receipt as a real income transaction (linked to parent)
    const { data: receiptRow, error: rcptErr } = await supabase.from('transactions').insert({
      household_id: receivingIncome.household_id,
      account_id: receiveForm.account_id,
      category_id: receivingIncome.category_id || null,
      type: 'income',
      amount,
      description: `${receivingIncome.description} (receipt)`,
      date: receiveForm.date,
      notes: receiveForm.notes || null,
      status: 'received',
      parent_income_id: receivingIncome.id,
      created_by: user.id,
    }).select('*').single()

    if (rcptErr) {
      await dialogAlert('Error recording receipt: ' + rcptErr.message)
      setReceiving(false)
      return
    }

    // 2. Increase the account balance by the amount actually received
    const { data: acct } = await supabase
      .from('accounts').select('balance').eq('id', receiveForm.account_id).single()
    if (acct) {
      await supabase
        .from('accounts')
        .update({ balance: acct.balance + amount })
        .eq('id', receiveForm.account_id)
    }

    // 3. Update the expected income progress
    const newReceived = receivedSoFar + amount
    const newStatus: IncomeStatus = newReceived >= receivingIncome.amount ? 'received' : 'partially_received'
    await supabase
      .from('transactions')
      .update({ received_amount: newReceived, status: newStatus })
      .eq('id', receivingIncome.id)

    if (receiptRow) setReceipts((prev) => [receiptRow as Transaction, ...prev])
    setIncomes((prev) => prev.map((i) => (i.id === receivingIncome.id ? { ...i, received_amount: newReceived, status: newStatus } : i)))
    setAccounts((prev) => prev.map((a) => (a.id === receiveForm.account_id ? { ...a, balance: a.balance + amount } : a)))

    if (household) clearDraft(household.id, 'income-receive-form')
    setReceivingIncome(null)
    setReceiveForm({ amount: '', account_id: '', date: new Date().toISOString().split('T')[0], notes: '' })
    setReceiving(false)
  }

  // Extra cash is a real inflow, so it updates the account immediately and
  // counts toward the month's allocation plan — but it is not expected income.
  const handleExtraSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!household || !user) return
    const amount = parseInt(extraForm.amount) || 0
    if (amount <= 0 || !extraForm.account_id) return

    setSavingExtra(true)
    const source = extraForm.source.trim()
    const result = await recordTransaction({
      householdId: household.id,
      userId: user.id,
      kind: 'income',
      amount,
      date: extraForm.date,
      accountId: extraForm.account_id,
      description: source || 'Extra cash',
      notes: extraForm.notes.trim() || null,
      inflowSource: source || null,
      isExtraIncome: true,
    })
    setSavingExtra(false)

    if (result.error) {
      await dialogAlert('Error recording extra cash: ' + result.error)
      return
    }

    setExtraForm({
      amount: '',
      source: '',
      account_id: '',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    })
    setShowExtraForm(false)
    if (household) clearDraft(household.id, 'income-extra-form')
    if (result.transactionId) {
      const { data: created } = await supabase.from('transactions').select('*').eq('id', result.transactionId).single()
      if (created) setIncomes((prev) => [created as Transaction, ...prev])
    }
    setAccounts((prev) => prev.map((a) => (a.id === extraForm.account_id ? { ...a, balance: a.balance + amount } : a)))
  }

  const handleEdit = (income: Transaction) => {
    setEditingIncome(income)
    setForm({
      amount: String(income.amount),
      description: income.description,
      account_id: income.account_id || '',
      category_id: income.category_id || '',
      date: income.date,
      notes: income.notes || '',
    })
    setShowForm(true)
  }

  // Deleting a receipt reverses its account contribution and parent progress
  const handleDeleteReceipt = async (rcpt: Transaction) => {
    if (!(await dialogConfirm(`Remove this receipt of ${formatCurrency(rcpt.amount)}? The money will be removed from the account.`))) return

    const { error } = await supabase.from('transactions').delete().eq('id', rcpt.id)
    if (error) {
      await dialogAlert('Error: ' + error.message)
      return
    }

    if (rcpt.account_id) {
      const { data: acct } = await supabase
        .from('accounts').select('balance').eq('id', rcpt.account_id).single()
      if (acct) {
        await supabase
          .from('accounts')
          .update({ balance: acct.balance - rcpt.amount })
          .eq('id', rcpt.account_id)
      }
    }

    if (rcpt.parent_income_id) {
      const parentRow = incomes.find((i) => i.id === rcpt.parent_income_id)
      const newReceived = Math.max(0, (parentRow?.received_amount || 0) - rcpt.amount)
      const newStatus = newReceived <= 0 ? 'expected' : 'partially_received'
      await supabase
        .from('transactions')
        .update({ received_amount: newReceived, status: newStatus })
        .eq('id', rcpt.parent_income_id)
      setIncomes((prev) => prev.map((i) => (i.id === rcpt.parent_income_id ? { ...i, received_amount: newReceived, status: newStatus } : i)))
    }
    setReceipts((prev) => prev.filter((r) => r.id !== rcpt.id))
    if (rcpt.account_id) setAccounts((prev) => prev.map((a) => (a.id === rcpt.account_id ? { ...a, balance: a.balance - rcpt.amount } : a)))
  }

  const handleDelete = async (income: Transaction) => {
    const incomeReceipts = receipts.filter((r) => r.parent_income_id === income.id)
    if (incomeReceipts.length > 0) {
      await dialogAlert('This expected income has receipts recorded against it. Remove the receipts first (in its payment history).')
      return
    }
    if (!(await dialogConfirm('Delete this income record?'))) return

    await supabase.from('transactions').delete().eq('id', income.id)

    // Only reverse the balance for one-shot received records with an account
    if (income.status === 'received' && income.account_id) {
      const { data: acct } = await supabase
        .from('accounts').select('balance').eq('id', income.account_id).single()
      if (acct) {
        await supabase
          .from('accounts')
          .update({ balance: acct.balance - income.amount })
          .eq('id', income.account_id)
      }
    }

    setIncomes((prev) => prev.filter((i) => i.id !== income.id))
    if (income.status === 'received' && income.account_id) {
      setAccounts((prev) => prev.map((a) => (a.id === income.account_id ? { ...a, balance: a.balance - income.amount } : a)))
    }
  }

  const handleCancelIncome = async (income: Transaction) => {
    if (income.received_amount && income.received_amount > 0) {
      await dialogAlert('This income already has money received against it and cannot be cancelled.')
      return
    }
    if (!(await dialogConfirm('Cancel this expected income?'))) return
    await supabase
      .from('transactions')
      .update({ status: 'cancelled' })
      .eq('id', income.id)
    setIncomes((prev) => prev.map((i) => (i.id === income.id ? { ...i, status: 'cancelled' } : i)))
  }

  const currentMonthIncomes = incomes.filter((i) => i.date.startsWith(currentMonth))
  // One-shot received rows have no child receipts, so count them directly.
  const oneShotReceived = currentMonthIncomes
    .filter((i) => i.status === 'received' && !(i.received_amount || 0))
    .reduce((sum, i) => sum + i.amount, 0)
  const totalReceived =
    receipts
      .filter((r) => r.date.startsWith(currentMonth))
      .reduce((sum, r) => sum + r.amount, 0) + oneShotReceived
  const totalExpected = currentMonthIncomes
    .filter((i) => i.status === 'expected' || i.status === 'partially_received')
    .reduce((sum, i) => sum + (i.amount - (i.received_amount || 0)), 0)
  const currentMonthExtra = currentMonthIncomes.filter((i) => i.is_extra_income)

  const getProgress = (income: Transaction) => {
    const received = income.received_amount || 0
    return income.amount > 0 ? Math.min((received / income.amount) * 100, 100) : 0
  }

  const getStatusBadge = (income: Transaction) => {
    const received = income.received_amount || 0
    const status = income.status as IncomeStatus
    if (status === 'cancelled') {
      return <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[10px] font-medium text-danger"><Ban className="h-2.5 w-2.5" /> Cancelled</span>
    }
    if (status === 'received' && received === 0) {
      // One-shot record (legacy or quick-added from Transactions page)
      return <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success"><Check className="h-2.5 w-2.5" /> Received</span>
    }
    if (received >= income.amount) {
      return <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success"><Check className="h-2.5 w-2.5" /> Fully received</span>
    }
    if (received > 0) {
      return <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-medium text-warning"><AlertCircle className="h-2.5 w-2.5" /> Partially received</span>
    }
    return <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-medium text-warning"><Clock className="h-2.5 w-2.5" /> Pending</span>
  }

  const getAccountName = (id?: string | null) => accounts.find((a) => a.id === id)?.name || '—'
  const recordedDate = (t: Transaction) => (t.created_at || '').split('T')[0] || '—'

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text">Money in</h1>
            <p className="text-sm text-text-muted">
              Plan what you expect, record what arrives, and give every naira a job.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setShowExtraForm(true)
                setExtraForm({
                  amount: '',
                  source: '',
                  account_id: accounts[0]?.id || '',
                  date: new Date().toISOString().split('T')[0],
                  notes: '',
                })
              }}
              className="btn-secondary"
            >
              <Gift className="h-4 w-4" />
              Record extra cash
            </button>
            <button
              onClick={() => { setShowForm(true); setEditingIncome(null); setForm({ amount: '', description: '', account_id: '', category_id: '', date: new Date().toISOString().split('T')[0], notes: '' }) }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add expected income
            </button>
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="stat-card">
            <ArrowDownCircle className="h-5 w-5 text-success" />
            <p className="stat-value text-success">{formatCurrency(totalReceived)}</p>
            <p className="stat-label">Money in this month</p>
          </div>
          <div className="stat-card">
            <Clock className="h-5 w-5 text-warning" />
            <p className="stat-value text-warning">{formatCurrency(totalExpected)}</p>
            <p className="stat-label">Still expected</p>
          </div>
          <div className="stat-card">
            <Gift className="h-5 w-5 text-cta" />
            <p className="stat-value text-cta">{formatCurrency(currentMonthExtra.reduce((sum, i) => sum + i.amount, 0))}</p>
            <p className="stat-label">Extra cash this month</p>
          </div>
        </div>

        {household && (
          <AllocationPlanCard
            householdId={household.id}
            month={currentMonth}
            receivedIncome={totalReceived}
            expectedIncome={totalExpected}
            onChanged={fetchData}
          />
        )}

        {/* Form */}
        <Modal
          open={showForm}
          title={editingIncome ? 'Edit expected income' : 'Add expected income'}
          description="Money you expect to receive. You record each payment when it arrives."
          onClose={() => { setShowForm(false); setEditingIncome(null) }}
          size="lg"
          footer={
            <ModalFormFooter
              formId="income-form"
              submitLabel={editingIncome ? 'Update' : 'Add expected income'}
              saving={saving}
              onCancel={() => { setShowForm(false); setEditingIncome(null) }}
            />
          }
        >
            <form id="income-form" onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="amount" className="label">Expected amount (₦)</label>
                  <input
                    id="amount"
                    type="number"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="input-field"
                    placeholder="0"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="description" className="label">Description</label>
                  <input
                    id="description"
                    type="text"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="input-field"
                    placeholder="e.g. Monthly salary"
                    required
                  />
                </div>
                <div>
                  <span className="label">Category</span>
                  <CategoryPicker
                    categories={categories.filter((c) => c.type === 'income')}
                    kind="income"
                    value={form.category_id}
                    onChange={(id) => setForm({ ...form, category_id: id })}
                    onCreate={(name) => createCategory(name, 'income')}
                  />
                </div>
                <div>
                  <label htmlFor="date" className="label">Expected date</label>
                  <input
                    id="date"
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="notes" className="label">Notes (optional)</label>
                  <input
                    id="notes"
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="input-field"
                    placeholder="Any additional notes"
                  />
                  <p className="mt-1 text-xs text-text-muted">
                    Expected income doesn't touch any account. Record receipts as the money arrives.
                  </p>
                </div>
              </div>
            </form>
        </Modal>

        {/* Receive-payment form (full or partial) */}
        <Modal
          open={!!receivingIncome}
          title="Record money received"
          description={receivingIncome ? `${receivingIncome.description} — outstanding ${formatCurrency(receivingIncome.amount - (receivingIncome.received_amount || 0))} of ${formatCurrency(receivingIncome.amount)}` : undefined}
          onClose={() => { setReceivingIncome(null); setReceiveForm({ amount: '', account_id: '', date: new Date().toISOString().split('T')[0], notes: '' }) }}
          size="lg"
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => { setReceivingIncome(null); setReceiveForm({ amount: '', account_id: '', date: new Date().toISOString().split('T')[0], notes: '' }) }}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReceive}
                disabled={!receiveForm.amount || !receiveForm.account_id || receiving}
                className="btn-primary"
              >
                <Wallet className="h-4 w-4" />
                {receiving ? 'Recording...' : 'Record receipt'}
              </button>
            </div>
          }
        >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="receive-amount" className="label">Amount received (₦)</label>
                  <input
                    id="receive-amount"
                    type="number"
                    value={receiveForm.amount}
                    onChange={(e) => setReceiveForm({ ...receiveForm, amount: e.target.value })}
                    className="input-field"
                    placeholder="0"
                    max={receivingIncome ? receivingIncome.amount - (receivingIncome.received_amount || 0) : undefined}
                    required
                  />
                  <p className="mt-1 text-xs text-text-muted">Partial amounts are fine — e.g. ₦100,000 of a ₦200,000 payment.</p>
                </div>
                <div>
                  <label htmlFor="receive-account" className="label">Into account</label>
                  <select
                    id="receive-account"
                    value={receiveForm.account_id}
                    onChange={(e) => setReceiveForm({ ...receiveForm, account_id: e.target.value })}
                    className="input-field"
                    required
                  >
                    <option value="">Select account</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="receive-date" className="label">Date received</label>
                  <input
                    id="receive-date"
                    type="date"
                    value={receiveForm.date}
                    onChange={(e) => setReceiveForm({ ...receiveForm, date: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
              </div>
              <p className="text-xs text-text-muted">
                Only the amount entered is added to the account — never the full expected amount.
              </p>
            </div>
        </Modal>

        {/* Extra cash — an inflow, but not expected income */}
        <Modal
          open={showExtraForm}
          title="Record extra cash"
          description="A gift, refund, side sale or windfall. It counts as money in, but not as expected income."
          onClose={() => setShowExtraForm(false)}
          size="lg"
          footer={
            <ModalFormFooter
              formId="extra-cash-form"
              submitLabel="Record extra cash"
              saving={savingExtra}
              disabled={!extraForm.amount || !extraForm.account_id}
              onCancel={() => setShowExtraForm(false)}
            />
          }
        >
          <form id="extra-cash-form" onSubmit={handleExtraSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="extra-amount" className="label">Amount (₦)</label>
                <input
                  id="extra-amount"
                  type="number"
                  value={extraForm.amount}
                  onChange={(e) => setExtraForm({ ...extraForm, amount: e.target.value })}
                  className="input-field"
                  placeholder="0"
                  required
                />
              </div>
              <div>
                <label htmlFor="extra-source" className="label">Where it came from</label>
                <input
                  id="extra-source"
                  type="text"
                  value={extraForm.source}
                  onChange={(e) => setExtraForm({ ...extraForm, source: e.target.value })}
                  className="input-field"
                  placeholder="e.g. Gift from Mum, refund, side sale"
                />
              </div>
              <div>
                <label htmlFor="extra-account" className="label">Into account</label>
                <select
                  id="extra-account"
                  value={extraForm.account_id}
                  onChange={(e) => setExtraForm({ ...extraForm, account_id: e.target.value })}
                  className="input-field"
                  required
                >
                  <option value="">Select account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({formatCurrency(a.balance)})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="extra-date" className="label">Date received</label>
                <input
                  id="extra-date"
                  type="date"
                  value={extraForm.date}
                  onChange={(e) => setExtraForm({ ...extraForm, date: e.target.value })}
                  className="input-field"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="extra-notes" className="label">Notes (optional)</label>
                <input
                  id="extra-notes"
                  type="text"
                  value={extraForm.notes}
                  onChange={(e) => setExtraForm({ ...extraForm, notes: e.target.value })}
                  className="input-field"
                  placeholder="Anything you want to remember later"
                />
                <p className="mt-1 text-xs text-text-muted">
                  The money is added to the account immediately and counts toward this month's plan.
                </p>
              </div>
            </div>
          </form>
        </Modal>

        {/* Income list */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-cta border-t-transparent" />
          </div>
        ) : incomes.length === 0 ? (
          <div className="card py-12 text-center">
            <ArrowDownCircle className="mx-auto h-10 w-10 text-text-light" />
            <p className="mt-3 text-sm text-text-muted">No income recorded yet</p>
            <button onClick={() => setShowForm(true)} className="btn-primary mt-4">
              <Plus className="h-4 w-4" />
              Add your first expected income
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {incomes.map((income) => {
              const incomeReceipts = receipts.filter((r) => r.parent_income_id === income.id)
              const received = income.received_amount || 0
              const outstanding = Math.max(0, income.amount - received)
              const progress = getProgress(income)
              const isActive = income.status === 'expected' || income.status === 'partially_received'
              const showProgress = received > 0 || income.status === 'partially_received'

              return (
                <div key={income.id} className="card-hover group">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        income.status === 'cancelled' ? 'bg-danger/10' : received >= income.amount && income.amount > 0 ? 'bg-success/10' : 'bg-warning/10'
                      }`}>
                        <ArrowDownCircle className={`h-5 w-5 ${
                          income.status === 'cancelled' ? 'text-danger' : received >= income.amount && income.amount > 0 ? 'text-success' : 'text-warning'
                        }`} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-text">{income.description}</p>
                          {income.is_extra_income && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-cta/10 px-2 py-0.5 text-[10px] font-medium text-cta">
                              <Gift className="h-2.5 w-2.5" /> Extra cash
                            </span>
                          )}
                          {getStatusBadge(income)}
                        </div>
                        <p className="text-xs text-text-muted">
                          {income.is_extra_income
                            ? `Received ${formatCurrency(income.amount)} • ${income.date}`
                            : `Expected ${formatCurrency(income.amount)} • Due ${income.date}`}
                          {income.is_extra_income && income.inflow_source && ` • From ${income.inflow_source}`}
                          {showProgress && (
                            <> • Received {formatCurrency(received)} • Outstanding {formatCurrency(outstanding)}</>
                          )}
                          {income.notes && ` • ${income.notes}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-sm font-semibold ${
                        income.status === 'cancelled' ? 'text-text-muted line-through' : 'text-text'
                      }`}>
                        {formatCurrency(income.amount)}
                      </span>
                      <div className="row-actions">
                        {isActive && outstanding > 0 && (
                          <button
                            onClick={() => {
                              setReceivingIncome(income)
                              setReceiveForm({
                                amount: String(outstanding),
                                account_id: income.account_id || '',
                                date: new Date().toISOString().split('T')[0],
                                notes: '',
                              })
                            }}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-cta/10 px-2.5 py-1.5 text-xs font-medium text-cta hover:bg-cta/20 cursor-pointer"
                          >
                            <Wallet className="h-4 w-4" />Receive
                          </button>
                        )}
                        {incomeReceipts.length > 0 && (
                          <IconButton
                            icon={History}
                            label="Payment history"
                            onClick={() => setShowHistoryFor(showHistoryFor === income.id ? null : income.id)}
                          />
                        )}
                        {isActive && received === 0 && (
                          <IconButton icon={X} label="Cancel this expected income" onClick={() => handleCancelIncome(income)} />
                        )}
                        <IconButton icon={Pencil} label="Edit income" onClick={() => handleEdit(income)} />
                        <IconButton icon={Trash2} label="Delete income" variant="danger" onClick={() => handleDelete(income)} />
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {showProgress && income.status !== 'cancelled' && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-text-muted mb-1">
                        <span className="tabular-nums">{formatCurrency(received)} of {formatCurrency(income.amount)} received</span>
                        <span>{Math.round(progress)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-surface-alt overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${progress >= 100 ? 'bg-success' : 'bg-cta'}`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Payment history */}
                  {showHistoryFor === income.id && (
                    <div className="mt-3 rounded-lg border border-border p-3">
                      <p className="mb-2 text-xs font-medium text-text-muted">Receipt history</p>
                      <div className="space-y-1.5">
                        {incomeReceipts.map((r) => (
                          <div key={r.id} className="group/rc flex items-center justify-between text-xs">
                            <span className="text-text-muted">
                              {r.date} • {formatCurrency(r.amount)} into {getAccountName(r.account_id)}
                              <span className="ml-1 text-text-light">(recorded {recordedDate(r)})</span>
                            </span>
                            <IconButton
                              icon={Trash2}
                              label="Remove this receipt (reverses the account balance)"
                              variant="danger"
                              onClick={() => handleDeleteReceipt(r)}
                              className="h-7 w-7"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Layout>
  )
}
