/**
 * Mascot artwork registry.
 *
 * Poses live as transparent WebP files under `male/` and `female/`. Vite's
 * eager glob means the app knows at build time whether a full female set
 * exists — the gender switch only appears when every pose is present, so a
 * half-finished asset drop can never leave broken images in the UI.
 */
export type MascotPose =
  | 'hello'
  | 'proud'
  | 'presenting'
  | 'wow'
  | 'thumbs-up'
  | 'steaming'

export type MascotGender = 'male' | 'female'

export const MASCOT_POSES: MascotPose[] = [
  'hello',
  'proud',
  'presenting',
  'wow',
  'thumbs-up',
  'steaming',
]

type PoseMap = Partial<Record<MascotPose, string>>

function byPose(modules: Record<string, string>): PoseMap {
  const map: PoseMap = {}
  for (const pose of MASCOT_POSES) {
    const entry = Object.entries(modules).find(([path]) => path.endsWith(`/${pose}.webp`))
    if (entry) map[pose] = entry[1]
  }
  return map
}

const malePoses = byPose(
  import.meta.glob('./male/*.webp', { eager: true, import: 'default' }) as Record<string, string>
)

const femalePoses = byPose(
  import.meta.glob('./female/*.webp', { eager: true, import: 'default' }) as Record<string, string>
)

/** True only when all six female poses are available. */
export const femaleMascotReady = MASCOT_POSES.every((pose) => Boolean(femalePoses[pose]))

export function getMascotSrc(gender: MascotGender, pose: MascotPose): string {
  if (gender === 'female' && femaleMascotReady) {
    return femalePoses[pose] ?? malePoses[pose] ?? ''
  }
  return malePoses[pose] ?? ''
}
