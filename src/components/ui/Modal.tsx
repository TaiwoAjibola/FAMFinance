import { useEffect, useRef, type ReactNode } from 'react'
import { Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ModalProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Wide variant for forms with grids. */
  size?: 'md' | 'lg'
}

/**
 * Accessible dialog.
 * - Mobile: bottom sheet sliding up, body scrolls inside, footer pinned
 *   above the safe-area with its own backdrop so it never clips.
 * - sm+ (web/tablet): centred panel, capped viewport height, body scrolls
 *   internally with header/footer pinned — the panel never touches the
 *   viewport edges, so long forms always remain scrollable.
 * The panel is a flex column with min-h-0 children, which is what makes
 * the internal overflow actually engage (a plain max-h + overflow child
 * collapses to the content height and gets cut off instead).
 */
export function Modal({ open, title, description, onClose, children, footer, size = 'md' }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  // Keep the latest onClose in a ref so the effect below runs only when the
  // dialog opens or closes. Depending on onClose directly re-ran the effect on
  // every render and pulled focus back to the first field while typing.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Focus the first real field so keyboard and screen-reader users land in the
    // form; fall back to the first button only for content-only dialogs.
    const panel = panelRef.current
    const focusTarget =
      panel?.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]), select, textarea') ??
      panel?.querySelector<HTMLElement>('button:not([aria-label="Close"])')
    focusTarget?.focus()

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        className="fade-enter absolute inset-0 bg-primary/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'modal-panel-enter relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-surface shadow-xl',
          // Mobile: bottom sheet (flush bottom, top corners rounded)
          'rounded-t-2xl',
          // sm+: centred floating panel with breathing room on every side
          'sm:max-h-[calc(100dvh-3rem)] sm:w-auto sm:rounded-2xl',
          size === 'lg' ? 'sm:max-w-2xl sm:flex-1' : 'sm:max-w-md sm:w-full'
        )}
        style={{ width: undefined }}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border p-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-text sm:text-lg">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-text-muted sm:text-sm">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-alt hover:text-text cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 [-webkit-overflow-scrolling:touch]">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

interface ModalFormFooterProps {
  /** id of the <form> this footer submits. Lets the buttons live outside the form. */
  formId: string
  submitLabel: string
  savingLabel?: string
  saving?: boolean
  disabled?: boolean
  onCancel: () => void
}

/** Standard Cancel + Save/Update footer for form modals. */
export function ModalFormFooter({
  formId,
  submitLabel,
  savingLabel = 'Saving…',
  saving,
  disabled,
  onCancel,
}: ModalFormFooterProps) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" onClick={onCancel} className="btn-secondary">
        Cancel
      </button>
      <button type="submit" form={formId} disabled={saving || disabled} className="btn-primary">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
        {saving ? savingLabel : submitLabel}
      </button>
    </div>
  )
}
