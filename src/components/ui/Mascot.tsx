import { clsx } from 'clsx'

export type MascotPose =
  | 'hello'
  | 'proud'
  | 'presenting'
  | 'wow'
  | 'thumbs-up'
  | 'steaming'

const POSE_SRC: Record<MascotPose, string> = {
  hello: '/mascot/hello.webp',
  proud: '/mascot/proud.webp',
  presenting: '/mascot/presenting.webp',
  wow: '/mascot/wow.webp',
  'thumbs-up': '/mascot/thumbs-up.webp',
  steaming: '/mascot/steaming.webp',
}

const POSE_ALT: Record<MascotPose, string> = {
  hello: 'Fam waving hello',
  proud: 'Fam looking proud',
  presenting: 'Fam presenting something',
  wow: 'Fam looking amazed',
  'thumbs-up': 'Fam giving a thumbs up',
  steaming: 'Fam looking frustrated',
}

interface MascotProps {
  pose?: MascotPose
  /** Rendered height in pixels. Width follows the artwork. */
  size?: number
  className?: string
  /** Decorative mascots should be hidden from screen readers. */
  decorative?: boolean
}

/**
 * The FamFinance mascot. The artwork is transparent PNG so it sits on any
 * surface without a card or background box.
 */
export function Mascot({ pose = 'proud', size = 96, className, decorative = false }: MascotProps) {
  return (
    <img
      src={POSE_SRC[pose]}
      alt={decorative ? '' : POSE_ALT[pose]}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={clsx('select-none object-contain', className)}
      style={{ height: size, width: 'auto' }}
    />
  )
}
