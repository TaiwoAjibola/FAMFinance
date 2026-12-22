import { clsx } from 'clsx'

interface WordmarkProps {
  /** Visual size step. Heights track the surrounding UI, not the font alone. */
  size?: 'sm' | 'md' | 'lg'
  /** Colour treatment. `dark` = light text for dark surfaces, `light` = ink text. */
  tone?: 'dark' | 'light'
  className?: string
  /** Inline style override (e.g. landing display face). */
  style?: React.CSSProperties
}

const SIZE_CLASS: Record<NonNullable<WordmarkProps['size']>, string> = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-3xl',
}

/**
 * The FamFinance wordmark. Text only — no icon, no mascot.
 * "Fam" carries the surface colour; "Finance" is set in Fraunces italic
 * gold so the name reads as one confident, two-tone lockup everywhere:
 * landing nav, app shell, and auth screens.
 */
export function Wordmark({ size = 'md', tone = 'light', className, style }: WordmarkProps) {
  return (
    <span
      className={clsx(
        'font-display font-semibold leading-none tracking-tight',
        SIZE_CLASS[size],
        tone === 'dark' ? 'text-white' : 'text-primary',
        className
      )}
      aria-label="FamFinance"
      style={style}
    >
      Fam<span className="italic text-accent">Finance</span>
    </span>
  )
}
