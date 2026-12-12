import type { Tier } from './look'

/** A tier chosen in settings, or auto-detection. */
export type Setting = 'auto' | Tier
/** Storage key of the graphics setting. */
export const tierKey = 'tag-chain.tier'
const tiers: Setting[] = ['auto', 'lite', 'medium', 'high']

/** Device hints used by detection. Missing hints count as unknown, not as weak. */
export interface Hints {
  memory?: number
  cores?: number
  coarse?: boolean
  gpu?: string
}
/** Read the persisted setting. A `?tier=` URL parameter wins for this page load only. */
export function readSetting(storage: Pick<Storage, 'getItem'> | undefined, search = ''): Setting {
  const fromUrl = new URLSearchParams(search).get('tier') as Setting | null
  if (fromUrl && tiers.includes(fromUrl)) return fromUrl
  try {
    const stored = storage?.getItem(tierKey) as Setting | null
    return stored && tiers.includes(stored) ? stored : 'auto'
  } catch {
    return 'auto'
  }
}
/** Persist the setting. Storage failures are ignored: the choice then lasts for this page load. */
export function writeSetting(storage: Pick<Storage, 'setItem'> | undefined, setting: Setting) {
  try {
    storage?.setItem(tierKey, setting)
  } catch {
    // Private mode or quota: keep the in-memory choice.
  }
}
/**
 * Pick a tier from device hints and the median frame time (ms) of the lite title screen.
 * Software renderers, small memory, few cores or slow frames get lite. Phones never get high.
 */
export function detect(frameMs: number, h: Hints): Tier {
  if (h.gpu && /swiftshader|llvmpipe|software|basic render/i.test(h.gpu)) return 'lite'
  if ((h.memory !== undefined && h.memory < 3) || (h.cores !== undefined && h.cores < 4)) return 'lite'
  if (frameMs > 24) return 'lite'
  if (!h.coarse && (h.memory ?? 4) >= 8 && (h.cores ?? 4) >= 8 && frameMs < 12) return 'high'
  return 'medium'
}
/** Renderer options per tier. Lite keeps the original look and pixel ratio cap. */
export function options(tier: Tier, liteRatio: number) {
  if (tier === 'high') return { pixelRatio: 2, antialias: true, anisotropy: 8 }
  if (tier === 'medium') return { pixelRatio: 1.5, antialias: true, anisotropy: 4 }
  return { pixelRatio: liteRatio, antialias: true, anisotropy: 1 }
}
/** Median of a list of numbers; 0 for an empty list. */
export function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  return s.length ? s[s.length >> 1] : 0
}
