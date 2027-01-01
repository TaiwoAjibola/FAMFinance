import { useEffect, useRef } from 'react'

const PREFIX = 'famfinance.draft.'

function storageKey(householdId: string, key: string): string {
  return `${PREFIX}${householdId}.${key}`
}

export function loadDraft<T>(householdId: string, key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(householdId, key))
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function saveDraft<T>(householdId: string, key: string, value: T): void {
  try {
    window.sessionStorage.setItem(storageKey(householdId, key), JSON.stringify(value))
  } catch {
    // sessionStorage full/blocked: drafts are a convenience, never a blocker.
  }
}

export function clearDraft(householdId: string, key: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(householdId, key))
  } catch {
    // ignore
  }
}

/**
 * Hydrates state from a session draft once, then mirrors every change
 * back to sessionStorage. Scope by household so switching households
 * never leaks one family's half-typed form into another.
 *
 * Usage:
 *   const [form, setForm] = useState(...)
 *   useDraft(householdId, 'income-form', form, setForm, [showForm])
 */
export function useDraft<T>(
  householdId: string | null | undefined,
  key: string,
  value: T,
  setValue: (v: T) => void,
  enabled: boolean = true,
): void {
  const hydratedFor = useRef<string | null>(null)

  // Hydrate once per household+key (empty deps on purpose: re-hydrating on
  // every render would clobber in-progress typing).
  useEffect(() => {
    if (!householdId || !enabled) return
    const scope = `${householdId}:${key}`
    if (hydratedFor.current === scope) return
    hydratedFor.current = scope
    const draft = loadDraft<T>(householdId, key)
    if (draft !== null) setValue(draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId, key, enabled])

  useEffect(() => {
    if (!householdId || !enabled) return
    saveDraft(householdId, key, value)
  }, [householdId, key, value, enabled])
}
