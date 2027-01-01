export interface User {
  id: string
  email: string
  full_name: string
  avatar_url?: string
  created_at: string
}

export type OnboardingState = 'pending' | 'completed' | 'skipped'

export interface Household {
  id: string
  name: string
  owner_id: string
  currency: string
  /** Restart month (YYYY-MM): earlier rows are archived history. */
  checkpoint_month?: string | null
  onboarding_state?: OnboardingState
  created_at: string
}

export type MemberRole = 'owner' | 'editor' | 'viewer'

export interface HouseholdMember {
  id: string
  household_id: string
  user_id: string
  role: MemberRole
  joined_at: string
  user?: User
}

export interface Invitation {
  id: string
  household_id: string
  email: string
  role: MemberRole
  status: 'pending' | 'accepted' | 'expired'
  invited_by: string
  created_at: string
  expires_at: string
  token: string
}

export type AccountType = 'bank' | 'cash' | 'savings' | 'other'

export interface Account {
  id: string
  household_id: string
  name: string
  type: AccountType
  balance: number
  currency: string
  description?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  household_id: string
  name: string
  type: 'income' | 'expense'
  icon?: string
  color?: string
  is_recurring: boolean
  sort_order: number
}

export type TransactionType = 'expense' | 'income' | 'transfer' | 'refund' | 'adjustment'

export interface Transaction {
  id: string
  household_id: string
  /** Null for expected-income placeholders (no account until received). */
  account_id: string | null
  to_account_id?: string
  category_id?: string
  type: TransactionType
  amount: number
  description: string
  date: string
  notes?: string
  receipt_url?: string
  planned_expense_id?: string
  installment_payment_id?: string
  budget_item_id?: string
  status?: string
  parent_income_id?: string
  received_amount?: number
  /** Free-text origin for extra cash, e.g. "Gift from Mum". */
  inflow_source?: string | null
  /** True when money came in but is not regular income. */
  is_extra_income?: boolean
  created_by: string
  created_at: string
  updated_at: string
  account?: Account
  to_account?: Account
  category?: Category
  creator?: User
}

export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom'

export interface RecurringExpense {
  id: string
  household_id: string
  category_id: string
  name: string
  amount: number
  frequency: RecurrenceFrequency
  start_date: string
  end_date?: string
  is_active: boolean
  effective_date: string
  created_at: string
  category?: Category
}

export interface MonthlyBudget {
  id: string
  household_id: string
  month: string
  total_income: number
  total_expenses: number
  total_savings: number
  cash_on_hand_target: number
  notes?: string
  created_at: string
  updated_at: string
}

/** Named percentage category inside a monthly budget (Essentials, Debt...). */
export interface BudgetGroup {
  id: string
  budget_id: string
  household_id: string
  name: string
  percent: number | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface BudgetItem {
  id: string
  budget_id: string
  group_id?: string | null
  category_id?: string
  custom_name?: string
  budgeted_amount: number
  spent_amount: number
  is_recurring: boolean
  percent_of_income?: number | null
  debt_id?: string | null
  savings_goal_id?: string | null
  category?: Category
}

export interface BudgetPayment {
  id: string
  budget_item_id: string
  amount: number
  date: string
  account_id?: string
  notes?: string
  transaction_id?: string
  created_at: string
  account?: Account
}

/** Top-level jobs money can be given at income setup. */
export type AllocationKind = 'spending' | 'savings' | 'debt' | 'obligations' | 'buffer' | 'custom'

export interface AllocationLine {
  id: string
  plan_id: string
  household_id: string
  name: string
  kind: AllocationKind
  percent: number
  sort_order: number
  created_at: string
  updated_at: string
}

export interface AllocationPlan {
  id: string
  household_id: string
  month: string
  name: string
  created_at: string
  updated_at: string
  lines?: AllocationLine[]
}

export type RepaymentFrequency = 'weekly' | 'biweekly' | 'monthly'

export interface Debt {
  id: string
  household_id: string
  lender_name: string
  amount: number
  amount_repaid: number
  date_borrowed: string
  due_date?: string | null
  notes?: string | null
  status: 'active' | 'fully_paid' | 'cancelled'
  created_by: string
  created_at: string
  updated_at: string
  currency?: string
  interest_rate?: number | null
  repayment_frequency?: RepaymentFrequency | null
  installment_amount?: number | null
  num_installments?: number | null
  first_payment_date?: string | null
}

export type PlannedExpenseStatus = 'planned' | 'partially_paid' | 'paid' | 'deferred' | 'cancelled'
export type PlannedExpensePriority = 'low' | 'medium' | 'high' | 'critical'

export interface PlannedExpense {
  id: string
  household_id: string
  title: string
  amount: number
  target_month: string
  due_date?: string
  priority: PlannedExpensePriority
  status: PlannedExpenseStatus
  category_id?: string
  notes?: string
  created_by: string
  created_at: string
  updated_at: string
  category?: Category
}

export interface InstallmentPlan {
  id: string
  household_id: string
  planned_expense_id: string
  total_amount: number
  num_installments: number
  installment_amount: number
  status: 'active' | 'completed' | 'cancelled'
  created_at: string
  planned_expense?: PlannedExpense
}

export interface InstallmentPayment {
  id: string
  installment_plan_id: string
  installment_number: number
  amount: number
  due_date: string
  paid_date?: string
  status: 'pending' | 'paid' | 'overdue'
  transaction_id?: string
  created_at: string
}

export type SavingsGoalStatus = 'active' | 'completed' | 'paused' | 'cancelled'

export interface SavingsGoal {
  id: string
  household_id: string
  name: string
  target_amount: number
  current_amount: number
  target_date?: string
  status: SavingsGoalStatus
  notes?: string
  destination_account_id?: string
  destination_account?: Account
  created_at: string
  updated_at: string
}

export type InstallmentStatus = 'pending' | 'paid' | 'skipped'

export interface ExternalObligation {
  id: string
  household_id: string
  person_name: string
  relationship: string
  obligation_type: string
  amount: number
  currency: string
  due_date?: string | null
  status: 'scheduled' | 'paid' | 'overdue' | 'waived'
  notes?: string | null
  source: string
  created_at: string
  updated_at: string
}

export type WhatsappPendingPromptStatus = 'awaiting_reply' | 'approved' | 'dismissed' | 'expired'

export interface WhatsappPendingPrompt {
  id: string
  household_id: string
  sender_phone: string
  capture_id: string
  status: WhatsappPendingPromptStatus
  created_at: string
  updated_at: string
}

export interface ObligationPayment {
  id: string
  obligation_id: string
  household_id: string
  amount: number
  date: string
  account_id?: string | null
  notes?: string | null
  transaction_id?: string | null
  created_at: string
}

export interface DebtRepayment {
  id: string
  debt_id: string
  amount: number
  date: string
  account_id?: string
  notes?: string
  transaction_id?: string
  created_at: string
  created_by?: string | null
  installment_number?: number | null
  due_date?: string | null
  status?: InstallmentStatus
  account?: Account
}

export interface SavingsContribution {
  id: string
  savings_goal_id: string
  amount: number
  type: 'contribution' | 'withdrawal'
  date: string
  notes?: string
  transaction_id?: string
  created_at: string
}

export interface CashOnHand {
  id: string
  household_id: string
  month: string
  target_amount: number
  current_amount: number
  notes?: string
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: string
  household_id: string
  user_id: string
  entity_type: string
  entity_id: string
  action: 'create' | 'update' | 'delete'
  changes: Record<string, { old: unknown; new: unknown }>
  created_at: string
  user?: User
}

export interface Notification {
  id: string
  household_id: string
  user_id: string
  type: 'reminder' | 'alert' | 'info'
  title: string
  message: string
  is_read: boolean
  entity_type?: string
  entity_id?: string
  created_at: string
}

export interface MonthlySummary {
  month: string
  opening_balance: number
  total_income: number
  total_expenses: number
  total_savings: number
  total_transfers: number
  closing_balance: number
  budget_variance: number
  outstanding_planned: number
  unpaid_obligations: number
  carryover: number
}
