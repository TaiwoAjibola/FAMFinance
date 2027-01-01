import { supabase } from '@/lib/supabase'
import type { Account, Household } from '@/types'

/** First date not archived by a checkpoint ('' = no checkpoint). */
export function checkpointFromDate(household: Household | null | undefined): string {
  const m = household?.checkpoint_month
  return m ? `${m}-01` : ''
}

/** True when a YYYY-MM-DD date falls before the checkpoint month. */
export function isBeforeCheckpoint(household: Household | null | undefined, date: string): boolean {
  const from = checkpointFromDate(household)
  return !!from && date < from
}

export interface CheckpointBalanceInput { accountId: string; balance: number }

/**
 * Performs the restart: sets each account balance to the real-world BC
 * amount and records one 'adjustment' transaction per account on the 1st
 * of the checkpoint month so the ledger explains the starting point.
 * Old rows are never deleted — the checkpoint filter archives them.
 */
export async function applyCheckpointRestart(input: {
  household: Household
  userId: string
  month: string
  balances: CheckpointBalanceInput[]
}): Promise<{ error: string | null }> {
  const { household, userId, month, balances } = input
  const date = `${month}-01`
  for (const b of balances) {
    const { error: balErr } = await supabase
      .from('accounts')
      .update({ balance: Math.round(b.balance) })
      .eq('id', b.accountId)
    if (balErr) return { error: balErr.message }

    const { data: acct } = await supabase.from('accounts').select('name').eq('id', b.accountId).single()
    const { error: txErr } = await supabase.from('transactions').insert({
      household_id: household.id,
      account_id: b.accountId,
      type: 'adjustment',
      amount: Math.max(1, Math.abs(Math.round(b.balance))),
      description: `Opening balance — ${acct?.name ?? 'account'}`,
      date,
      notes: 'Checkpoint restart: balance set to what the account really holds.',
      status: 'received',
      created_by: userId,
    })
    if (txErr) return { error: txErr.message }
  }
  return { error: null }
}

export type { Account }
