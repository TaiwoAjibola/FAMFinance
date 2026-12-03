import { useAuth } from '@/contexts/AuthContext'
import { useHousehold } from '@/contexts/HouseholdContext'
import { useMascotPreferences } from '@/contexts/MascotContext'
import { Layout } from '@/components/layout/Layout'
import { Mascot } from '@/components/ui/Mascot'
import type { MascotGender } from '@/assets/mascot'
import { Check, LogOut, Palette, User, Users } from 'lucide-react'

export function SettingsPage() {
  const { user, signOut } = useAuth()
  const { household, members } = useHousehold()

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-text">Settings</h1>
          <p className="text-sm text-text-muted">Manage your account and household</p>
        </div>

        {/* Profile */}
        <div className="card">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cta/10">
              <User className="h-5 w-5 text-cta" />
            </div>
            <h2 className="text-lg font-semibold text-text">Profile</h2>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-text">Name</p>
                <p className="text-xs text-text-muted">{user?.full_name || 'Not set'}</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-text">Email</p>
                <p className="text-xs text-text-muted">{user?.email}</p>
              </div>
            </div>
          </div>
        </div>

        <MascotPicker />

        {/* Household */}
        <div className="card">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10">
              <Users className="h-5 w-5 text-accent" />
            </div>
            <h2 className="text-lg font-semibold text-text">Household</h2>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-text">Household name</p>
                <p className="text-xs text-text-muted">{household?.name}</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-text">Members</p>
                <p className="text-xs text-text-muted">{members.length} member{members.length !== 1 ? 's' : ''}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sign out */}
        <div className="card">
          <button
            onClick={signOut}
            className="flex items-center gap-2 text-sm text-danger hover:text-danger/80 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>
    </Layout>
  )
}

const MASCOT_OPTIONS: { value: MascotGender; label: string; blurb: string }[] = [
  { value: 'male', label: 'Male', blurb: 'Tie and all' },
  { value: 'female', label: 'Female', blurb: 'Bow and lashes' },
]

/**
 * Only rendered when a complete female art set exists, so the switch can never
 * point at missing images. The choice is per-device and costs no migration.
 */
function MascotPicker() {
  const { gender, setGender, femaleAvailable } = useMascotPreferences()
  if (!femaleAvailable) return null

  return (
    <div className="card">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10">
          <Palette className="h-5 w-5 text-accent" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-text">Choose your Fam</h2>
          <p className="text-xs text-text-muted">
            Pick who greets you around the app. Saved on this device.
          </p>
        </div>
      </div>

      <div role="radiogroup" aria-label="Mascot style" className="grid grid-cols-2 gap-3">
        {MASCOT_OPTIONS.map((option) => {
          const selected = gender === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setGender(option.value)}
              className={`relative flex flex-col items-center rounded-xl border p-4 transition-colors cursor-pointer ${
                selected
                  ? 'border-cta bg-cta/5 ring-1 ring-cta'
                  : 'border-border hover:bg-surface-alt'
              }`}
            >
              {selected && (
                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-cta text-white">
                  <Check className="h-3 w-3" />
                </span>
              )}
              <Mascot
                pose="proud"
                size={88}
                gender={option.value}
                decorative
                motion={selected ? 'idle' : 'none'}
              />
              <p className="mt-2 text-sm font-medium text-text">{option.label}</p>
              <p className="text-[11px] text-text-muted">{option.blurb}</p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
