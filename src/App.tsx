import { BrowserRouter, Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import React, { Suspense, lazy } from 'react'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { HouseholdProvider, useHousehold } from '@/contexts/HouseholdContext'
import { FinanceActionsProvider } from '@/contexts/FinanceActionsContext'
import { OnboardingProvider } from '@/contexts/OnboardingContext'
import { LoginPage } from '@/pages/LoginPage'
import { SignUpPage } from '@/pages/SignUpPage'
import { SetupPage } from '@/pages/SetupPage'
import { LandingPage } from '@/pages/LandingPage'
import { DialogProvider } from '@/components/ui/Dialog'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const { household, loading: hhLoading } = useHousehold()

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-primary">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          <p className="mt-3 text-sm text-text-light">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  if (hhLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-primary">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
          <p className="mt-3 text-sm text-text-light">Loading...</p>
        </div>
      </div>
    )
  }
  if (!household) return <Navigate to="/setup" replace />

  return <>{children}</>
}

// Lazy load pages for code splitting (named exports)
const DashboardPageLazy = lazy(() => import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const AccountsPageLazy = lazy(() => import('@/pages/AccountsPage').then(m => ({ default: m.AccountsPage })))
const IncomePageLazy = lazy(() => import('@/pages/IncomePage').then(m => ({ default: m.IncomePage })))
const ExpensesPageLazy = lazy(() => import('@/pages/ExpensesPage').then(m => ({ default: m.ExpensesPage })))
const TransactionsPageLazy = lazy(() => import('@/pages/TransactionsPage').then(m => ({ default: m.TransactionsPage })))
const BudgetPageLazy = lazy(() => import('@/pages/BudgetPage').then(m => ({ default: m.BudgetPage })))
const PlannedExpensesPageLazy = lazy(() => import('@/pages/PlannedExpensesPage').then(m => ({ default: m.PlannedExpensesPage })))
const SavingsPageLazy = lazy(() => import('@/pages/SavingsPage').then(m => ({ default: m.SavingsPage })))
const HouseholdPageLazy = lazy(() => import('@/pages/HouseholdPage').then(m => ({ default: m.HouseholdPage })))
const SettingsPageLazy = lazy(() => import('@/pages/SettingsPage').then(m => ({ default: m.SettingsPage })))
const InvitePageLazy = lazy(() => import('@/pages/InvitePage').then(m => ({ default: m.InvitePage })))
const DebtsPageLazy = lazy(() => import('@/pages/DebtsPage').then(m => ({ default: m.DebtsPage })))
const InsightsPageLazy = lazy(() => import('@/pages/InsightsPage').then(m => ({ default: m.InsightsPage })))
// Admin statistics exist only in the development build; the import is removed from production.
const AdminPageLazy = import.meta.env.DEV
  ? lazy(() => import('@/pages/AdminPage').then(m => ({ default: m.AdminPage })))
  : null

/** Restores scroll per route (sessionStorage) and scrolls to top on
 *  genuine navigation. Returning to a page lands where you left it. */
function ScrollManager() {
  const { pathname } = useLocation()
  const positions = React.useRef<Record<string, number>>({})
  const first = React.useRef(true)

  React.useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('famfinance.scroll')
      if (raw) positions.current = JSON.parse(raw) as Record<string, number>
    } catch { /* ignore */ }
  }, [])

  React.useEffect(() => {
    if (first.current) {
      first.current = false
      const saved = positions.current[pathname]
      if (typeof saved === 'number') window.scrollTo(0, saved)
      return
    }
    const saved = positions.current[pathname]
    window.scrollTo(0, typeof saved === 'number' ? saved : 0)
  }, [pathname])

  React.useEffect(() => {
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        positions.current[pathname] = window.scrollY
        try { window.sessionStorage.setItem('famfinance.scroll', JSON.stringify(positions.current)) } catch { /* ignore */ }
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [pathname])

  return null
}

/** If a lazy chunk 404s (stale tab after a deploy), reload once to fetch
 *  the current build instead of stranding the user on a broken page. */
function useChunkLoadHeal(): void {
  React.useEffect(() => {
    const heal = (message: string) => {
      if (!/Failed to fetch dynamically imported module|Loading chunk|dynamically imported/i.test(message)) return
      let retried = '0'
      try { retried = window.sessionStorage.getItem('famfinance.chunk-retry') || '0' } catch { /* ignore */ }
      if (retried === '1') return
      try { window.sessionStorage.setItem('famfinance.chunk-retry', '1') } catch { /* ignore */ }
      window.location.reload()
    }
    const onError = (e: ErrorEvent) => heal(e.message || '')
    const onRejection = (e: PromiseRejectionEvent) => heal(e.reason instanceof Error ? e.reason.message : String(e.reason ?? ''))
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])
}

function LoadingSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-primary">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent" />
        <p className="mt-3 text-sm text-text-light">Loading...</p>
      </div>
    </div>
  )
}

function AppRoutes() {
  useChunkLoadHeal()
  const { user, loading: authLoading } = useAuth()
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite')

  if (authLoading) {
    return <LoadingSpinner />
  }

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route path="/login" element={user && !inviteToken ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route path="/signup" element={user && !inviteToken ? <Navigate to="/" replace /> : <SignUpPage />} />
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/" element={user ? <ProtectedRoute><DashboardPageLazy /></ProtectedRoute> : <LandingPage />} />
        <Route path="/accounts" element={<ProtectedRoute><AccountsPageLazy /></ProtectedRoute>} />
        <Route path="/income" element={<ProtectedRoute><IncomePageLazy /></ProtectedRoute>} />
        <Route path="/expenses" element={<ProtectedRoute><ExpensesPageLazy /></ProtectedRoute>} />
        <Route path="/transactions" element={<ProtectedRoute><TransactionsPageLazy /></ProtectedRoute>} />
        <Route path="/debts" element={<ProtectedRoute><DebtsPageLazy /></ProtectedRoute>} />
        <Route path="/budget" element={<ProtectedRoute><BudgetPageLazy /></ProtectedRoute>} />
        <Route path="/planned" element={<ProtectedRoute><PlannedExpensesPageLazy /></ProtectedRoute>} />
        <Route path="/savings" element={<ProtectedRoute><SavingsPageLazy /></ProtectedRoute>} />
        <Route path="/history" element={<Navigate to="/transactions" replace />} />
        <Route path="/household" element={<ProtectedRoute><HouseholdPageLazy /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsPageLazy /></ProtectedRoute>} />
        <Route path="/insights" element={<ProtectedRoute><InsightsPageLazy /></ProtectedRoute>} />
        <Route path="/invite/:token" element={<InvitePageLazy />} />
        {AdminPageLazy && <Route path="/admin" element={<AdminPageLazy />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <AuthProvider>
        <HouseholdProvider>
          <FinanceActionsProvider>
            <OnboardingProvider>
              <DialogProvider>
                <AppRoutes />
              </DialogProvider>
            </OnboardingProvider>
          </FinanceActionsProvider>
        </HouseholdProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
