import { Registry } from './registry'
import type { Tier } from './look'

/** A tier chosen in settings, or auto-detection. */
export type Setting = 'auto' | Tier
/** Storage key of the graphics setting. */
export const tierKey = 'tag-chain.tier'
const tiers: Setting[] = ['auto', 'lite', 'medium', 'max']

/** Device hints used by detection. Missing hints count as unknown, not as weak. */
export interface Hints {
  memory?: number
  cores?: number
  coarse?: boolean
  gpu?: string
  /** False when the browser gave no WebGL2 context (three.js needs it): lite. */
  webgl?: boolean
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
 * Software renderers, small memory, few cores or slow frames get lite. Promotion requires additional live evidence.
 */
export function detect(frameMs: number, h: Hints): Tier {
  if (h.webgl === false) return 'lite'
  if (h.gpu && /swiftshader|llvmpipe|software|basic render/i.test(h.gpu)) return 'lite'
  if ((h.memory !== undefined && h.memory < 3) || (h.cores !== undefined && h.cores <= 4)) return 'lite'
  if (frameMs > 24) return 'lite'

  return 'medium'
}
/**
 * The tier `auto` starts on: max wherever `detect` accepts the device for the photo tiers (it rejects software
 * rendering, no WebGL2, memory under 3 GB, 4 cores or fewer and slow frames), else lite. The governor in `Quality`
 * still drops max to medium (then lite) on frame drops or a memory warning, latched for the session.
 */
export function defaultTier(frameMs: number, h: Hints): Tier {
  return detect(frameMs, h) === 'lite' ? 'lite' : 'max'
}
const profiles = new Registry<{ id: Tier; pixelRatio: number; anisotropy: number }>()
profiles.register({ id: 'lite', pixelRatio: 0, anisotropy: 1 })
profiles.register({ id: 'medium', pixelRatio: 1.5, anisotropy: 4 })
profiles.register({ id: 'max', pixelRatio: 1.65, anisotropy: 8 })
/** Use native resolution on small screens without multisampling the entire city. */
export function options(tier: Tier, liteRatio: number) {
  const p = profiles.get(tier)
  return { pixelRatio: p.pixelRatio || liteRatio, anisotropy: p.anisotropy, antialias: false }
}
/** Highest pixel ratio of a screen on any tier: 1.5 on phones (touch screens), 2 elsewhere. */
export function pixelCap(phone: boolean) {
  return phone ? 1.5 : 2
}
/** Median of a list of numbers; 0 for an empty list. */
export function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  return s.length ? s[s.length >> 1] : 0
}
/** Measured signals. Browser hints are optional. */
export interface Signals extends Hints {
  saveData?: boolean
  downlink?: number
  effectiveType?: string
}
/** Quality decisions latch for a session, independent of simulation state. */
export class Quality {
  frames: number[] = []
  locked = false
  reason: 'weak' | 'steady' | 'fast' | 'drops' | 'warning' = 'steady'
  selected: Tier
  /** Told of every change of the selected tier with its cause (the `?perf` overlay's governor log). */
  watch?: (from: Tier, to: Tier, cause: string) => void
  /** Initialise afresh even when the previous build stored a good tier. */
  constructor(
    public setting: Setting,
    readonly hints: Signals,
  ) {
    this.selected = this.base()
    this.choose(setting)
  }
  private base(): Tier {
    return this.hints.saveData ||
      (this.hints.downlink !== undefined && this.hints.downlink < 2) ||
      /2g/.test(this.hints.effectiveType ?? '')
      ? 'lite'
      : defaultTier(16, this.hints)
  }
  /** A deliberate manual selection can override a previous guard. */
  choose(setting: Setting) {
    const from = this.selected
    this.setting = setting
    this.frames = []
    this.selected = setting === 'auto' ? (this.locked ? 'lite' : this.base()) : setting
    if (from !== this.selected) this.watch?.(from, this.selected, 'menu')
    this.reason =
      setting === 'max' && this.base() === 'lite'
        ? 'warning'
        : this.locked && setting === 'auto'
          ? 'drops'
          : this.base() === 'lite'
            ? 'weak'
            : 'steady'
  }
  /** Latch the lower profile until the next session. `cause` names what asked for it (frames, or an event's type). */
  pressure(cause = 'warning') {
    if (this.setting === 'auto' || this.selected === 'max') {
      const from = this.selected
      this.selected = this.selected === 'max' ? 'medium' : 'lite'
      if (from !== this.selected) this.watch?.(from, this.selected, cause)
      this.locked = true
      this.reason = 'drops'
      this.frames = []
    }
  }
  /** Observe frame intervals in milliseconds and measured throughput in Mbit/s. */
  sample(ms: number, rate: number) {
    if (ms <= 0 || this.selected === 'lite') return
    if (this.setting === 'auto' && this.base() === 'lite') return
    this.frames.push(ms)
    if (this.frames.length > 240) this.frames.shift()
    let span = 0,
      bad = 0,
      count = 0
    for (let i = this.frames.length - 1; i >= 0 && span < 3000; i--) {
      span += this.frames[i]
      count++
      if (this.frames[i] > 20) bad++
    }
    if (span >= 2950 && bad >= count * 0.1) {
      this.pressure('frames')
      return
    }
    if (
      !this.locked &&
      this.setting === 'auto' &&
      this.frames.length >= 120 &&
      rate >= 8 &&
      (this.hints.downlink ?? 8) >= 8 &&
      (this.hints.memory ?? 0) >= 6 &&
      this.frames.slice(-120).filter((t) => t < 14).length >= 114
    ) {
      if (this.selected !== 'max') this.watch?.(this.selected, 'max', 'fast')
      this.selected = 'max'
      this.reason = 'fast'
    }
  }
}
/** Sample only transfer entries from this build. Cached responses provide no network evidence. */
export function throughput() {
  const assets = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(
    (r) => r.transferSize && r.name.includes('/assets/'),
  )
  if (!assets.length) return 0
  return (
    (assets.reduce((sum, r) => sum + r.encodedBodySize, 0) * 0.008) /
    Math.max(1, Math.max(...assets.map((r) => r.responseEnd)) - Math.min(...assets.map((r) => r.startTime)))
  )
}
