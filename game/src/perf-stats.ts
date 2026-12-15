// Statistics of the `?perf` overlay (src/perf.ts). Free of the DOM so the tests drive it with plain numbers.
// Everything is preallocated: adding a frame time never allocates.

/** Frame budget at 60 Hz and twice that (ms). */
export const budget = [1000 / 60, 2000 / 60] as const
/**
 * A frame counts as over a budget only past this allowance (ms): browser frame timestamps at a steady 60 Hz wobble
 * by a few tenths of a millisecond around 16.67, which is not a missed frame.
 */
export const jitter = 0.8

/** Nearest-rank percentile (0..1) of the first `n` values of a sorted array; 0 when empty. */
export function nearestRank(sorted: ArrayLike<number>, n: number, p: number) {
  if (n <= 0) return 0
  return sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))]
}

/** Rolling window of the last `size` frame times. */
export class Ring {
  readonly values: Float32Array
  private readonly scratch: Float32Array
  head = 0
  count = 0
  /** Preallocates the window and its sort buffer. */
  constructor(readonly size: number) {
    this.values = new Float32Array(size)
    this.scratch = new Float32Array(size)
  }
  /** Add one frame time, overwriting the oldest when full. */
  push(ms: number) {
    this.values[this.head] = ms
    this.head = (this.head + 1) % this.size
    if (this.count < this.size) this.count++
  }
  /** Empty the window (a new screen starts). */
  clear() {
    this.head = 0
    this.count = 0
  }
  /** p50, p95, worst and the shares over 16.7 and 33.3 ms of the window; sorts a preallocated copy. */
  read(out: Summary) {
    const n = this.count
    const s = this.scratch
    let over = 0,
      over2 = 0
    for (let i = 0; i < n; i++) {
      const v = this.values[i]
      s[i] = v
      if (v > budget[0] + jitter) over++
      if (v > budget[1] + jitter) over2++
    }
    s.subarray(0, n).sort()
    out.n = n
    out.p50 = nearestRank(s, n, 0.5)
    out.p95 = nearestRank(s, n, 0.95)
    out.worst = n ? s[n - 1] : 0
    out.over = n ? over / n : 0
    out.over2 = n ? over2 / n : 0
    return out
  }
}

/** Frame-time statistics of a window or a slot. */
export interface Summary {
  n: number
  p50: number
  p95: number
  worst: number
  /** Share (0..1) of frames over 16.7 ms (plus `jitter`). */
  over: number
  /** Share (0..1) of frames over 33.3 ms (plus `jitter`). */
  over2: number
}
/** A zeroed summary to fill (allocated once by the caller). */
export const summary = (): Summary => ({ n: 0, p50: 0, p95: 0, worst: 0, over: 0, over2: 0 })

/**
 * Histogram bins: 0.25 ms wide up to 64 ms, then 2 ms wide up to 320 ms; longer frames share the last bin and
 * keep their exact worst.
 */
export const binMs = 0.25
const fine = 64 / binMs,
  coarseMs = 2,
  bins = fine + (320 - 64) / coarseMs + 1
/** Bin of a frame time. */
export const binOf = (ms: number) =>
  ms < 64 ? Math.max(0, Math.floor(ms / binMs)) : Math.min(bins - 1, fine + Math.floor((ms - 64) / coarseMs))
/** Upper edge (ms) of a bin; Infinity for the last. */
const edge = (b: number) => (b < fine ? (b + 1) * binMs : b < bins - 1 ? 64 + (b - fine + 1) * coarseMs : Infinity)

/** Frame-time histograms, one per slot (a slot is a minute, a run or the whole session). */
export class Histograms {
  readonly counts: Uint32Array
  readonly totals: Uint32Array
  readonly worst: Float32Array
  readonly over: Uint32Array
  readonly over2: Uint32Array
  /** Preallocates every slot. */
  constructor(readonly slots: number) {
    this.counts = new Uint32Array(slots * bins)
    this.totals = new Uint32Array(slots)
    this.worst = new Float32Array(slots)
    this.over = new Uint32Array(slots)
    this.over2 = new Uint32Array(slots)
  }
  /** Add one frame time to a slot; slots out of range are ignored. */
  add(slot: number, ms: number) {
    if (slot < 0 || slot >= this.slots) return
    this.counts[slot * bins + binOf(ms)]++
    this.totals[slot]++
    if (ms > this.worst[slot]) this.worst[slot] = ms
    if (ms > budget[0] + jitter) this.over[slot]++
    if (ms > budget[1] + jitter) this.over2[slot]++
  }
  /** Empty one slot (a new run). */
  clear(slot: number) {
    this.counts.fill(0, slot * bins, (slot + 1) * bins)
    this.totals[slot] = this.worst[slot] = this.over[slot] = this.over2[slot] = 0
  }
  /** Nearest-rank percentile of a slot: the upper edge of its bin (at most 0.25 ms high below 64 ms, 2 ms below 320 ms), never past the worst frame. */
  quantile(slot: number, p: number) {
    const n = this.totals[slot]
    if (!n) return 0
    const rank = Math.min(n, Math.max(1, Math.ceil(p * n)))
    let seen = 0
    for (let b = 0; b < bins; b++) {
      seen += this.counts[slot * bins + b]
      if (seen >= rank) return Math.min(edge(b), this.worst[slot])
    }
    return this.worst[slot]
  }
  /** Fill `out` with the statistics of a slot. */
  read(slot: number, out: Summary) {
    const n = this.totals[slot]
    out.n = n
    out.p50 = this.quantile(slot, 0.5)
    out.p95 = this.quantile(slot, 0.95)
    out.worst = this.worst[slot]
    out.over = n ? this.over[slot] / n : 0
    out.over2 = n ? this.over2[slot] / n : 0
    return out
  }
}

/** Session minute (from page load) of a `performance.now()` time. */
export const minuteOf = (ms: number) => Math.floor(ms / 60000)

/** Changes of the selected tier, with the session time (ms) they happened at; keeps the first `cap`. */
export class GovernorLog {
  readonly entries: { at: number; from: string; to: string; cause: string }[] = []
  dropped = 0
  /** Keeps the first `cap` changes. */
  constructor(readonly cap = 24) {}
  /** Record one change of the selected tier. */
  add(at: number, from: string, to: string, cause: string) {
    if (this.entries.length >= this.cap) this.dropped++
    else this.entries.push({ at, from, to, cause })
  }
  /** One line per change: "m3.2 max>medium frames". */
  lines() {
    const out = this.entries.map((e) => `m${(e.at / 60000).toFixed(1)} ${e.from}>${e.to} ${causes[e.cause] ?? e.cause}`)
    if (this.dropped) out.push(`+${this.dropped} more`)
    return out
  }
}
const causes: Record<string, string> = {
  frames: 'frames (10% over 20 ms in 3 s)',
  fast: 'fast frames (promoted)',
  menu: 'menu choice',
}

/** Milliseconds with one decimal. */
export const ms1 = (v: number) => v.toFixed(1)
/** Percent with one decimal. */
export const pct = (v: number) => (v * 100).toFixed(1) + '%'
