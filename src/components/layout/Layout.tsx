import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { useFinanceActions } from '@/contexts/FinanceActionsContext'
import { Mascot } from '@/components/ui/Mascot'
import { JoeyMascot } from '@/components/ui/JoeyMascot'
import { AskFamSheet } from '@/components/finance/AskFamSheet'
import {
  LayoutDashboard,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowRightLeft,
  PiggyBank,
  Calendar,
  Target,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Users,
  HandCoins,
} from 'lucide-react'

const navGroups = [
  {
    label: 'Money',
    items: [
      { path: '/', label: 'Home', icon: LayoutDashboard },
      { path: '/income', label: 'Money in', icon: ArrowDownCircle },
      { path: '/expenses', label: 'Money out', icon: ArrowUpCircle },
      { path: '/accounts', label: 'Accounts', icon: Wallet },
      { path: '/transactions', label: 'History', icon: ArrowRightLeft },
    ],
  },
  {
    label: 'Plan',
    items: [
      { path: '/budget', label: 'Budget', icon: Calendar },
      { path: '/planned', label: 'Coming up', icon: Target },
      { path: '/savings', label: 'Savings', icon: PiggyBank },
      { path: '/debts', label: 'Debts', icon: HandCoins },
    ],
  },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [askOpen, setAskOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const { household } = useHousehold()
  const { openTransaction } = useFinanceActions()

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile header */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-surface px-4 lg:hidden">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-text-muted hover:bg-surface-alt cursor-pointer"
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link to="/" className="flex items-center gap-1.5 text-lg font-bold text-primary">
          <Mascot pose="proud" size={28} decorative />
          FamFinance
        </Link>
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="inline-flex items-center gap-1 rounded-lg p-2 text-text-muted hover:bg-surface-alt cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-cta text-xs font-medium text-white">
              {user?.full_name?.charAt(0) || user?.email?.charAt(0) || '?'}
            </div>
            <ChevronDown className="h-4 w-4" />
          </button>
          {profileOpen && (
            <div className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-border bg-surface shadow-lg">
              <div className="border-b border-border p-3">
                <p className="text-sm font-medium text-text">{user?.full_name || user?.email}</p>
                <p className="text-xs text-text-muted">{household?.name}</p>
              </div>
              <div className="p-1">
                <Link
                  to="/household"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-alt hover:text-text cursor-pointer"
                >
                  <Users className="h-4 w-4" />
                  Household
                </Link>
                <Link
                  to="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface-alt hover:text-text cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger/5 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-full w-64 flex-col border-r border-border bg-surface transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex h-14 items-center border-b border-border px-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-primary">
            <Mascot pose="proud" size={30} decorative />
            FamFinance
          </Link>
        </div>

        <div className="border-b border-border p-3">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-text-light">Record</p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => { setSidebarOpen(false); openTransaction('income') }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-success/5 hover:text-success cursor-pointer"
            >
              <ArrowDownCircle className="h-4 w-4 text-success" />
              Money in
            </button>
            <button
              type="button"
              onClick={() => { setSidebarOpen(false); openTransaction('expense') }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-danger/5 hover:text-danger cursor-pointer"
            >
              <ArrowUpCircle className="h-4 w-4 text-danger" />
              Money out
            </button>
            <button
              type="button"
              onClick={() => { setSidebarOpen(false); openTransaction('transfer') }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-cta/5 hover:text-cta cursor-pointer"
            >
              <ArrowRightLeft className="h-4 w-4 text-cta" />
              Move money
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          {navGroups.map((group) => (
            <div key={group.label} className="mb-2 last:mb-0">
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-text-light">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive = location.pathname === item.path
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200 ${
                        isActive
                          ? 'bg-cta/10 text-cta'
                          : 'text-text-muted hover:bg-surface-alt hover:text-text'
                      }`}
                    >
                      <item.icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-border p-3">
          <div className="space-y-1">
            <Link
              to="/household"
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200 ${
                location.pathname === '/household'
                  ? 'bg-cta/10 text-cta'
                  : 'text-text-muted hover:bg-surface-alt hover:text-text'
              }`}
            >
              <Users className="h-4 w-4" />
              Household
            </Link>
            <Link
              to="/settings"
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200 ${
                location.pathname === '/settings'
                  ? 'bg-cta/10 text-cta'
                  : 'text-text-muted hover:bg-surface-alt hover:text-text'
              }`}
            >
              <Settings className="h-4 w-4" />
              Settings
            </Link>
          </div>
          <div className="mt-2 rounded-lg bg-surface-alt p-3">
            <p className="text-xs text-text-muted">Household</p>
            <p className="text-sm font-medium text-text">{household?.name || 'No household'}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-text-muted hover:bg-danger/5 hover:text-danger transition-colors duration-200 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="lg:ml-64">
        <div className="container-app py-4 pb-24 sm:py-6 lg:py-8 lg:pb-8">{children}</div>
      </main>

      {/* Joey companion — reacts globally via useMascot() triggers from
          income/expense/account/budget/savings/debt/chat actions. */}
      <div
        aria-hidden
        className="pointer-events-none fixed bottom-[7.5rem] right-2 z-30 origin-bottom-right scale-[0.62] sm:bottom-36 sm:right-4 sm:scale-90 lg:bottom-24 lg:right-8 lg:scale-100"
      >
        <JoeyMascot size={88} decorative />
      </div>

      {/* Floating assistant — no dedicated AI page needed. */}
      <button
        type="button"
        onClick={() => setAskOpen(true)}
        className="fixed bottom-24 right-4 z-30 flex items-center gap-2 rounded-full border border-border bg-surface py-1.5 pl-1.5 pr-3 shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-surface-alt cursor-pointer lg:bottom-6 lg:right-6"
        aria-label="Ask Fam"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cta/10">
          <JoeyMascot size={34} decorative tilt={false} coins={false} />
        </span>
        <span className="text-sm font-semibold text-text">Ask Fam</span>
      </button>

      <AskFamSheet open={askOpen} onClose={() => setAskOpen(false)} />

      {/* Mobile quick actions — the primary "record something" entry point on
          phones and tablets, where the sidebar is hidden. */}
      <QuickActionBar />
    </div>
  )
}

function QuickActionBar() {
  const navigate = useNavigate()
  const { openTransaction } = useFinanceActions()

  const items = [
    { label: 'Money in', icon: ArrowDownCircle, tone: 'text-success', run: () => openTransaction('income') },
    { label: 'Money out', icon: ArrowUpCircle, tone: 'text-danger', run: () => openTransaction('expense') },
    { label: 'Move', icon: ArrowRightLeft, tone: 'text-cta', run: () => openTransaction('transfer') },
    { label: 'Debts', icon: HandCoins, tone: 'text-warning', run: () => navigate('/debts') },
  ]

  return (
    <nav
      aria-label="Quick actions"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="grid grid-cols-4">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.run}
            className="flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-text-muted transition-colors hover:bg-surface-alt cursor-pointer"
          >
            <item.icon className={`h-5 w-5 ${item.tone}`} />
            {item.label}
          </button>
        ))}
      </div>
    </nav>
  )
}
