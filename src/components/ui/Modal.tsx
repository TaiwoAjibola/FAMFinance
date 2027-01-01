import type { ReactNode } from 'react'
import { DialogFormFooter, DialogShell } from './Dialog'

interface ModalProps {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** md (default) or lg for grid forms. Placement/scroll contract lives in DialogShell. */
  size?: 'md' | 'lg'
}

/**
 * Backwards-compatible alias over DialogShell.
 * One system everywhere: bottom sheet below lg, centred panel on lg+,
 * internal body scroll with pinned header/footer, focus-trapped.
 */
export function Modal({ open, title, description, onClose, children, footer, size = 'md' }: ModalProps) {
  return (
    <DialogShell open={open} title={title} description={description} onClose={onClose} footer={footer} size={size}>
      {children}
    </DialogShell>
  )
}

export function ModalFormFooter(props: {
  formId: string
  submitLabel: string
  savingLabel?: string
  saving?: boolean
  disabled?: boolean
  onCancel: () => void
}) {
  return <DialogFormFooter {...props} />
}
