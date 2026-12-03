import { clsx } from 'clsx'
import {
  getMascotSrc,
  type MascotGender,
  type MascotPose,
} from '@/assets/mascot'
import { useMascotPreferences } from '@/contexts/MascotContext'

export type { MascotPose }

/**
 * How the artwork moves.
 * - `none`: static (default, safest in dense UI)
 * - `idle`: a slow loop matched to the pose
 * - `enter`: a single soft entrance
 * - `celebrate`: a single happy pop
 * - `warn`: a single short shake
 */
export type MascotMotion = 'none' | 'idle' | 'enter' | 'celebrate' | 'warn'

const POSE_ALT: Record<MascotPose, string> = {
  hello: 'Fam waving hello',
  proud: 'Fam looking proud',
  presenting: 'Fam presenting something',
  wow: 'Fam looking amazed',
  'thumbs-up': 'Fam giving a thumbs up',
  steaming: 'Fam looking frustrated',
}

const IDLE_ANIMATION: Record<MascotPose, string> = {
  hello: 'mascot-sway',
  proud: 'mascot-breathe',
  presenting: 'mascot-float',
  wow: 'mascot-sparkle',
  'thumbs-up': 'mascot-nod',
  steaming: 'mascot-fume',
}

const ONE_SHOT_ANIMATION: Record<Exclude<MascotMotion, 'none' | 'idle'>, string> = {
  enter: 'mascot-enter',
  celebrate: 'mascot-celebrate',
  warn: 'mascot-warn',
}

function motionClass(pose: MascotPose, motion: MascotMotion): string | undefined {
  if (motion === 'none') return undefined
  if (motion === 'idle') return IDLE_ANIMATION[pose]
  return ONE_SHOT_ANIMATION[motion]
}

interface MascotProps {
  pose?: MascotPose
  /** Rendered height in pixels. Width follows the artwork. */
  size?: number
  className?: string
  /** Decorative mascots should be hidden from screen readers. */
  decorative?: boolean
  motion?: MascotMotion
  /** Overrides the household preference (used by the Settings previews). */
  gender?: MascotGender
}

/**
 * The FamFinance mascot. The artwork is transparent WebP so it sits on any
 * surface without a card or background box.
 */
export function Mascot({
  pose = 'proud',
  size = 96,
  className,
  decorative = false,
  motion = 'none',
  gender,
}: MascotProps) {
  const { gender: preferredGender } = useMascotPreferences()
  const activeGender = gender ?? preferredGender

  return (
    <img
      src={getMascotSrc(activeGender, pose)}
      alt={decorative ? '' : POSE_ALT[pose]}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={clsx(
        'select-none object-contain',
        motionClass(pose, motion),
        className
      )}
      style={{ height: size, width: 'auto' }}
    />
  )
}
