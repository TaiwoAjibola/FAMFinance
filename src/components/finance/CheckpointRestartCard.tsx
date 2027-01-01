import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { formatCurrency, getCurrentMonth, getMonthLabel } from '@/lib/utils'
import { applyCheckpointRestart } from '@/lib/checkpoint'
import { Modal } from '@/components/ui/Modal'
import { Flag, RotateCcw, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { Account } from '@/types'
import { useDialog } from '@/components/ui/Dialog'

/**
 * "Start fresh from this month" — the checkpoint restart.
 *
 * Members who stopped recording for a while choose a restart month, type
 * what each account really holds today, and continue from there. Nothing
 * is deleted: rows before the checkpoint month stay in the ledger as
 * archived history, hidden from the live pages. Owner-only.
 */
export function CheckpointRestartCard() {
  const { user } = useAuth()
  const { confirm: dialogConfirm } = useDialog()
  const { household, members, can, setCheckpointMonth, refreshHousehold } = useHousehold()
  const currentUserRole = members.find((m) => m.user_id === user?.id)?.role
  const isOwner = currentUserRole === 'owner' || can('manage_checkpoint')

  const [accounts, setAccounts] = useState<Account[]>([])
  const [wizardOpen, setWizardOpen] = useState(false)
  const [restartMonth, setRestartMonth] = useState(getCurrentMonth())
  const [balances, setBalances] = useState<Record<string, string>>({})
  const [clearAt, setClearAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justDone, setJustDone] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!household) return
    void (async () => {
      const { data } = await supabase
        .from('accounts')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_active', true)
        .order('name')
      setAccounts((data as Account[]) || [])
    })()
  }, [household])

  if (!household) return null
  if (!isOwner) return null

  const checkpointMonth = household.checkpoint_month ?? null

  const openWizard = () => {
    setError(null)
    setJustDone(false)
    setRestartMonth(checkpointMonth ?? getCurrentMonth())
    setClearAt('')
    const seed: Record<string, string> = {}
    for (const a of accounts) seed[a.id] = String(a.balance)
    setBalances(seed)
    setWizardOpen(true)
  }

  const doRestart = async () => {
    if (!user) return
    // Type-to-confirm guard: owner must type the restart month label.
    if (clearAt.trim().toLowerCase() !== restartMonth) {
      setError(`Type ${restartMonth} exactly to confirm.`)
      return
    }
    setBusy(true)
    setError(null)
    const inputs = accounts.map((a) => ({
      accountId: a.id,
      balance: Math.round(Number(balances[a.id]) || 0),
    }))
    const { error: applyErr } = await applyCheckpointRestart({
      household,
      userId: user.id,
      month: restartMonth,
      balances: inputs,
    })
    if (applyErr) {
      setBusy(false)
      setError(applyErr)
      return
    }
    const { error: cpErr } = await setCheckpointMonth(restartMonth)
    setBusy(false)
    if (cpErr) {
      setError(cpErr)
      return
    }
    setWizardOpen(false)
    setJustDone(true)
    await refreshHousehold()
  }

  const clearCheckpoint = async () => {
    if (!(await dialogConfirm('Remove the restart checkpoint? All archived history will show again in the live pages. Account balances will not change.'))) return
    setActionError(null)
    const { error } = await setCheckpointMonth(null)
    if (error) setActionError(error)
    else await refreshHousehold()
  }

  return (
    <div className="card">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10">
          <Flag className="h-5 w-5 text-accent" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-text">Start fresh from a month</h2>
          <p className="mt-0.5 text-xs text-muted">
            Stopped recording for a while? Choose the month you&rsquo;re restarting from and set what each
            account really holds today. Nothing is deleted — earlier months stay in your ledger as history,
            just hidden from the live pages.
          </p>
        </div>
      </div>

      {checkpointMonth ? (
        <div className="mt-4 space-y-3">
          <p className="rounded-lg bg-success/10 px-3.5 py-3 text-sm text-success">
            <span className="font-medium">Restarted from {getMonthLabel(checkpointMonth)}.</span>{' '}
            <span className="text-text-muted">Everything before {getMonthLabel(checkpointMonth)} is archived history.</span>
          </p>
          {actionError && (
            <p role="alert" className="rounded-lg bg-danger/10 px-3.5 py-3 text-sm text-danger">
              {actionError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openWizard} className="btn-primary text-sm">
              <RotateCcw className="h-4 w-4" aria-hidden /> Restart from a different month
            </button>
            <button type="button" onClick={() => void clearCheckpoint()} className="btn-secondary text-sm">
              Show all history again
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          {actionError && (
            <p role="alert" className="mb-3 rounded-lg bg-danger/10 px-3.5 py-3 text-sm text-danger">
              {actionError}
            </p>
          )}
          <button type="button" onClick={openWizard} className="btn-primary text-sm">
            <Flag className="h-4 w-4" aria-hidden /> Restart from this month
          </button>
        </div>
      )}

      <Modal
        open={wizardOpen}
        title="Restart from a month"
        description="This hides everything before the restart month from the live pages. Your full ledger stays on record."
        onClose={() => setWizardOpen(false)}
        size="lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setWizardOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void doRestart()}
              disabled={busy || clearAt.trim() !== restartMonth}
              className="btn-primary"
            >
              {busy ? 'Restarting…' : 'Restart from this month'}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <label htmlFor="cp-month" className="label">Restart month</label>
            <input
              id="cp-month"
              type="month"
              value={restartMonth}
              onChange={(e) => setRestartMonth(e.target.value)}
              className="input-field"
            />
            <p className="mt-1 text-xs text-text-muted">
              Everything before {restartMonth ? getMonthLabel(restartMonth) : 'that month'} becomes archived
              history. The month itself starts clean.
            </p>
          </div>

          <div>
            <p className="label">What each account really holds today</p>
            <p className="mb-2 text-xs text-text-muted">
              Open your bank app / cash and type the real balance. We&rsquo;ll set the account to that amount
              and record an opening-balance entry so the ledger explains it.
            </p>
            <div className="space-y-2">
              {accounts.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-xl border border-border px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{a.name}</p>
                    <p className="text-xs text-text-muted">
                      {a.currency} · currently recorded {formatCurrency(a.balance, a.currency)}
                    </p>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={balances[a.id] ?? ''}
                    onChange={(e) => setBalances((prev) => ({ ...prev, [a.id]: e.target.value }))}
                    className="input-field w-36 text-right tabular-nums"
                    aria-label={`Real balance for ${a.name}`}
                    placeholder="0"
                  />
                </div>
              ))}
              {accounts.length === 0 && (
                <p className="rounded-xl bg-surface-alt px-3.5 py-3 text-sm text-text-muted">
                  No active accounts yet. Add an account first, then restart.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-warning/10 px-3.5 py-3 text-xs leading-relaxed text-warning">
            <p className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                <strong>Nothing is deleted.</strong> Months before {restartMonth || 'the restart month'} stay in
                your database as history (you can restore them any time with “Show all history again”), but
                they&rsquo;ll be hidden from Home, History, Income, and Expenses. Debts, savings goals, and
                budgets carry over exactly as they are.
              </span>
            </p>
          </div>

          <div>
            <label htmlFor="cp-confirm" className="label">
              Type <span className="tabular-nums font-semibold">{restartMonth}</span> to confirm
            </label>
            <input
              id="cp-confirm"
              type="text"
              value={clearAt}
              onChange={(e) => setClearAt(e.target.value)}
              className="input-field tabular-nums"
              placeholder={restartMonth}
              autoComplete="off"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          )}

          {justDone && (
            <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3.5 py-2.5 text-sm text-success">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden /> Restarted. Your ledger now starts from{' '}
              {getMonthLabel(restartMonth)}.
            </p>
          )}
        </div>
      </Modal>

      {justDone && !wizardOpen && (
        <p className="mt-3 flex items-center gap-2 text-sm text-success">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden /> Done — you&rsquo;re starting fresh from{' '}
          {checkpointMonth ? getMonthLabel(checkpointMonth) : ''}.
        </p>
      )}
    </div>
  )
}
