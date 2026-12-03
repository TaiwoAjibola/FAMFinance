import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { femaleMascotReady, type MascotGender } from '@/assets/mascot'

const STORAGE_KEY = 'famfinance.mascot.gender'

interface MascotPreferences {
  gender: MascotGender
  femaleAvailable: boolean
  setGender: (gender: MascotGender) => void
}

const MascotContext = createContext<MascotPreferences | null>(null)

function readStoredGender(): MascotGender {
  if (!femaleMascotReady || typeof window === 'undefined') return 'male'
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'female' ? 'female' : 'male'
  } catch {
    return 'male'
  }
}

/**
 * Remembers which Fam the person prefers on this device. Kept local so the
 * choice costs no migration and each household member can pick their own.
 */
export function MascotProvider({ children }: { children: React.ReactNode }) {
  const [gender, setGenderState] = useState<MascotGender>(readStoredGender)

  const setGender = useCallback((next: MascotGender) => {
    if (next === 'female' && !femaleMascotReady) return
    setGenderState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage can be blocked in private mode; the in-memory choice still works.
    }
  }, [])

  // Keep two open tabs in sync.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      setGenderState(event.newValue === 'female' && femaleMascotReady ? 'female' : 'male')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(
    () => ({ gender, femaleAvailable: femaleMascotReady, setGender }),
    [gender, setGender]
  )

  return <MascotContext.Provider value={value}>{children}</MascotContext.Provider>
}

export function useMascotPreferences(): MascotPreferences {
  const value = useContext(MascotContext)
  if (!value) throw new Error('useMascotPreferences must be used inside MascotProvider')
  return value
}
