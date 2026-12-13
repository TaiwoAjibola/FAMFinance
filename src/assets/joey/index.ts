/**
 * Joey the kangaroo — artwork registry.
 *
 * Transparent WebPs generated from the source JPEGs in `mascot/` by
 * `scripts/build-joey-assets.mjs`. Vite's eager glob means the app knows at
 * build time which poses exist; any state without its own file falls back
 * gracefully (state → wave → idle) so missing art can never break the UI.
 */
export type JoeyState =
  | 'idle'
  | 'wave'
  | 'walk'
  | 'income'
  | 'expense'
  | 'celebrate'
  | 'budget'
  | 'account'
  | 'debt'
  | 'aiListen'
  | 'aiTalk'

export const JOEY_STATES: JoeyState[] = [
  'idle',
  'wave',
  'walk',
  'income',
  'expense',
  'celebrate',
  'budget',
  'account',
  'debt',
  'aiListen',
  'aiTalk',
]

const FILE_BY_STATE: Record<JoeyState, string> = {
  idle: 'idle',
  wave: 'wave',
  walk: 'walk',
  income: 'income',
  expense: 'expense',
  celebrate: 'celebrate',
  budget: 'budget',
  account: 'account',
  debt: 'debt',
  aiListen: 'ai-listen',
  aiTalk: 'ai-talk',
}

/** Where to look when a state's own artwork is missing. */
export const JOEY_FALLBACKS: Partial<Record<JoeyState, JoeyState[]>> = {
  aiListen: ['idle', 'wave'],
  aiTalk: ['budget', 'wave'],
  income: ['wave', 'idle'],
  expense: ['wave', 'idle'],
  celebrate: ['wave', 'idle'],
  budget: ['wave', 'idle'],
  account: ['wave', 'idle'],
  debt: ['wave', 'idle'],
  walk: ['idle', 'wave'],
  wave: ['idle'],
}

const modules = import.meta.glob('./*.webp', { eager: true, import: 'default' }) as Record<
  string,
  string
>

const urlByFile = new Map<string, string>()
for (const [path, url] of Object.entries(modules)) {
  const file = path.split('/').pop()?.replace(/\.webp$/, '')
  if (file) urlByFile.set(file, url)
}

/** True when Joey has dedicated artwork for this state. */
export function hasJoeyArt(state: JoeyState): boolean {
  return urlByFile.has(FILE_BY_STATE[state])
}

/** True when the minimum usable set (idle + wave) exists. */
export const joeyReady = urlByFile.has('idle') && urlByFile.has('wave')

export function getJoeySrc(state: JoeyState): string {
  const direct = urlByFile.get(FILE_BY_STATE[state])
  if (direct) return direct
  for (const fallback of JOEY_FALLBACKS[state] ?? []) {
    const url = urlByFile.get(FILE_BY_STATE[fallback])
    if (url) return url
  }
  return urlByFile.get('wave') ?? urlByFile.get('idle') ?? ''
}
