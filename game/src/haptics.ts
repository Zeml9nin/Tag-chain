// Short vibrations on run events, from the view layer only (never from the simulation). Absent where the browser has
// no Vibration API (iOS Safari): no switch is shown and nothing is called.
import type { Bus, Role } from './types'

/** Storage key of the vibration setting ('off' or anything else for on). */
export const hapticsKey = 'tag-chain.haptics'
/** Patterns in ms (vibrate, pause, vibrate...). Constants: a call allocates nothing. */
export const patterns = {
  catch: [70, 50, 140],
  bribe: [30, 40, 30],
  cash: 15,
  hit: 45,
  nearMiss: 10,
} as const
/** Names of the patterns. */
export type Buzz = keyof typeof patterns
/** A stronger pattern may cut into a weaker one that has just started; never the other way round. */
const rank: Record<Buzz, number> = { nearMiss: 0, cash: 1, hit: 2, bribe: 3, catch: 4 }
type Vibrate = (pattern: number | readonly number[]) => boolean
/** True when this browser can vibrate. */
export function canVibrate(nav: { vibrate?: unknown } | undefined = globalThis.navigator) {
  return typeof nav?.vibrate === 'function'
}
/** Read the persisted setting. Vibration is on unless the player switched it off. */
export function readHaptics(storage: Pick<Storage, 'getItem'> | undefined) {
  try {
    return storage?.getItem(hapticsKey) !== 'off'
  } catch {
    return true
  }
}
/** Remember the choice. */
export function writeHaptics(storage: Pick<Storage, 'setItem'> | undefined, on: boolean) {
  try {
    storage?.setItem(hapticsKey, on ? 'on' : 'off')
  } catch {}
}
let on = readHaptics(globalThis.localStorage)
/** True when vibration is switched on (and supported). */
export function hapticsOn() {
  return on && canVibrate()
}
/** Switch vibration on or off and remember it. */
export function setHaptics(next: boolean) {
  on = next
  writeHaptics(globalThis.localStorage, next)
}
/**
 * Subscribe a run's bus to vibrations for the local role: the catch, a bribe, a cash bundle taken (the runner's
 * wallet grows without a bribe), the start of a hit, and a near miss of this role. Listeners die with the bus.
 * `vibrate` is injectable for tests; within 80 ms only a stronger pattern replaces the last one, so
 * a hit and a near miss in the same tick give the hit.
 */
export function haptics(bus: Bus, role: Role, vibrate?: Vibrate, now: () => number = () => performance.now()) {
  const nav = globalThis.navigator as Navigator | undefined
  // Browsers refuse (and log) a vibration before the first real tap; skip the call instead.
  const active = () => (nav as { userActivation?: { hasBeenActive: boolean } } | undefined)?.userActivation?.hasBeenActive !== false
  const send: Vibrate | undefined = vibrate ?? (canVibrate(nav) ? (p) => active() && nav!.vibrate(p as number | number[]) : undefined)
  if (!send) return
  let last = -Infinity,
    level = 0,
    wallet = -1,
    hit = false
  const buzz = (kind: Buzz) => {
    if (!on || (typeof document !== 'undefined' && document.hidden)) return
    const t = now()
    if (t - last < 80 && rank[kind] <= level) return
    last = t
    level = rank[kind]
    try {
      send(patterns[kind])
    } catch {}
  }
  bus.on('caught', () => buzz('catch'))
  bus.on('bribe', () => buzz('bribe'))
  bus.on('nearMiss', (who) => who === role && buzz('nearMiss'))
  bus.on('distanceChanged', (e) => {
    if (e.hit && !hit) buzz('hit')
    hit = e.hit
    if (role === 'runner' && wallet >= 0 && e.wallet > wallet) buzz('cash')
    wallet = e.wallet
  })
}
