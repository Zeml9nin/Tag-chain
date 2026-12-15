// First-run hints: shown in the first run of each role only (persisted), or again after "How to play" in the menu.
import type { Role } from './types'

/** Storage key: the roles whose hints were shown, comma separated. */
export const hintsKey = 'tag-chain.hints'
function seen(storage: Pick<Storage, 'getItem'> | undefined) {
  try {
    return (storage?.getItem(hintsKey) ?? '').split(',')
  } catch {
    // No storage: never nag on every run.
    return ['runner', 'chaser']
  }
}
/** True when this role's hints have not been shown yet. */
export function hintsDue(storage: Pick<Storage, 'getItem'> | undefined, role: Role) {
  return !seen(storage).includes(role)
}
/** Remember that this role's hints were shown. */
export function markHints(storage: (Pick<Storage, 'getItem'> & Pick<Storage, 'setItem'>) | undefined, role: Role) {
  const list = seen(storage).filter((r) => r && r !== role)
  try {
    storage?.setItem(hintsKey, [...list, role].join(','))
  } catch {}
}
/** Show the hints again in the next run of each role. */
export function resetHints(storage: Pick<Storage, 'removeItem'> | undefined) {
  try {
    storage?.removeItem(hintsKey)
  } catch {}
}
/**
 * Steps through `count` hints by simulation tick. The first (the control) goes when the player acts or after `ticks`;
 * the others only after `ticks`, so constant swiping does not skip them unread. -1 when done. Never blocks input.
 */
export class Hints {
  private index = 0
  private since = -1
  /** `count` hints, each shown at least `ticks` unless the control hint is dismissed. */
  constructor(
    private count: number,
    private ticks = 210,
  ) {}
  /** Current hint at this tick. */
  at(tick: number) {
    if (this.index >= this.count) return -1
    if (this.since < 0) this.since = tick
    if (tick - this.since >= this.ticks) {
      this.index++
      this.since = tick
    }
    return this.index < this.count ? this.index : -1
  }
  /** The player changed lane: the control hint has done its job. */
  acted() {
    if (this.index === 0) {
      this.index = 1
      this.since = -1
    }
  }
}
