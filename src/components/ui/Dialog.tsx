import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ */
/*  Dialog system (UI/UX Pro Max audited)                              */
/*                                                                     */
/*  ONE placement rule everywhere:                                   */
/*    < lg (phones/tablets): bottom sheet, rises from the bottom,    */
/*      full-width, top corners rounded, drag-handle affordance.     */
/*    >= lg (desktop): centred panel, never touches viewport edges.  */
/*  Body always scrolls internally (flex-col + min-h-0 + overflow),  */
/*  header/footer pinned. Focus trapped, Escape closes, focus       */
/*  restored to the opener, body scroll locked, reduced-motion safe. */
/* ------------------------------------------------------------------ */

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface DialogContextValue {
  alert: (message: string, opts?: { title?: string }) => Promise<void>
  confirm: (message: string, opts?: { title?: string; confirmLabel?: string }) => Promise<boolean>
}

const DialogContext = createContext<DialogContextValue | null>(null)

type DialogRequest =
  | { kind: 'alert'; title: string; message: string; resolve: (v: void) => void }
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; resolve: (v: boolean) => void }

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null)
  const resolverRef = useRef<((v: boolean | void) => void) | null>(null)

  const alert = useCallback((message: string, opts?: { title?: string }) => {
    return new Promise<void>((resolve) => {
      resolverRef.current = resolve as (v: boolean | void) => void
      setRequest({ kind: 'alert', title: opts?.title ?? 'Notice', message, resolve })
    })
  }, [])

  const confirm = useCallback((message: string, opts?: { title?: string; confirmLabel?: string }) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve as (v: boolean | void) => void
      setRequest({
        kind: 'confirm',
        title: opts?.title ?? 'Are you sure?',
        message,
        confirmLabel: opts?.confirmLabel ?? 'Confirm',
        resolve,
      })
    })
  }, [])

  const close = useCallback(
    (value?: boolean) => {
      setRequest((current) => {
        if (!current) return null
        if (current.kind === 'confirm') current.resolve(value ?? false)
        else current.resolve()
        return null
      })
      resolverRef.current = null
    },
    []
  )

  const value = { alert, confirm }

  return (
    <DialogContext.Provider value={value}>
      {children}
      {request && <NoticeDialog request={request} onClose={close} />}
    </DialogContext.Provider>
  )
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider')
  return ctx
}

function NoticeDialog({ request, onClose }: { request: DialogRequest; onClose: (v?: boolean) => void }) {
  const isConfirm = request.kind === 'confirm'
  const Icon = isConfirm ? AlertTriangle : request.title === 'Done' ? CheckCircle2 : Info
  const iconTone = isConfirm
    ? 'bg-danger/10 text-danger'
    : request.title === 'Done'
      ? 'bg-success/10 text-success'
      : 'bg-cta/10 text-cta'

  return (
    <DialogShell
      open
      title={request.title}
      description={request.message}
      onClose={() => onClose(false)}
      size="sm"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {isConfirm && (
            <button type="button" onClick={() => onClose(false)} className="btn-secondary">
              Cancel
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => onClose(true)}
            className={isConfirm ? 'btn-danger' : 'btn-primary'}
          >
            {isConfirm ? request.confirmLabel : 'OK'}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', iconTone)}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <p className="pt-1 text-sm leading-relaxed text-text-muted">{request.message}</p>
      </div>
    </DialogShell>
  )
}

/* ------------------------------------------------------------------ */
/*  Shell — the single placement/scroll/focus contract                 */
/* ------------------------------------------------------------------ */

export interface DialogShellProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** Content-only dialogs (no first-field focus). */
  initialFocus?: 'first-field' | 'panel'
}

export function DialogShell({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  initialFocus = 'first-field',
}: DialogShellProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement as HTMLElement | null
    const panel = panelRef.current

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTarget =
      initialFocus === 'panel'
        ? panel
        : (panel?.querySelector<HTMLElement>(
            'input:not([type="hidden"]):not([disabled]), select, textarea'
          ) ??
          panel?.querySelector<HTMLElement>('button:not([aria-label="Close"])') ??
          panel)
    // Let the enter animation start before focusing (avoids a jump).
    const raf = requestAnimationFrame(() => focusTarget?.focus({ preventScroll: true }))

    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = previousOverflow
      cancelAnimationFrame(raf)
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open, initialFocus])

  if (!open) return null

  const panel = (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center lg:p-6"
      role="presentation"
    >
      <div
        className="fade-enter absolute inset-0 bg-primary/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          'modal-panel-enter relative flex max-h-[94dvh] w-full flex-col overflow-hidden bg-surface shadow-2xl outline-none',
          // Bottom sheet on phones/tablets (flush bottom, top rounded)
          'rounded-t-[1.75rem] border-t border-border',
          // Centred panel on desktop (floating, every side breathes)
          'lg:max-h-[calc(100dvh-3rem)] lg:w-full lg:rounded-3xl lg:border lg:border-border',
          size === 'sm' && 'lg:max-w-sm',
          size === 'md' && 'lg:max-w-md',
          size === 'lg' && 'lg:max-w-2xl sm:max-w-[calc(100vw-3rem)]'
        )}
      >
        {/* Grab handle (sheet affordance, mobile/tablet only) */}
        <div className="flex justify-center pt-2.5 lg:hidden" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-border-strong" />
        </div>

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-snug text-text sm:text-lg">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs leading-relaxed text-text-muted sm:text-sm">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-alt hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cta cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 [-webkit-overflow-scrolling:touch]">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-border bg-surface px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  )

  return createPortal(panel, document.body)
}

/** Standard Cancel + Save/Update footer for form dialogs. */
export function DialogFormFooter({
  formId,
  submitLabel,
  savingLabel = 'Saving…',
  saving,
  disabled,
  onCancel,
}: {
  formId: string
  submitLabel: string
  savingLabel?: string
  saving?: boolean
  disabled?: boolean
  onCancel: () => void
}) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" onClick={onCancel} className="btn-secondary">
        Cancel
      </button>
      <button type="submit" form={formId} disabled={saving || disabled} className="btn-primary">
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {saving ? savingLabel : submitLabel}
      </button>
    </div>
  )
}

export { Loader2 }
