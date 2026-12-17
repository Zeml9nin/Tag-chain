/** A recording always keeps its author's role. */
export type Role = 'runner' | 'chaser'
/**
 * Zero-based tick actions, in arrival order. Wire codes 0-3 in this order (see wire.ts). `S` (code 3), the dash (runner
 * sprint, chaser lunge), exists on rules 9 sets and recording v4 only; the simulation ignores it on earlier rules.
 */
export type Action = 'L' | 'R' | 'J' | 'S'
/** Equipment and behaviour choices. */
export type Slot = 'cap' | 'outfit' | 'shoes' | 'reaction' | 'dance'
/**
 * Portable input-only format. Result names the winning role. Versions: 2 the straight course (standalone replay
 * only), 3 a route set with rules <= 8, 4 a route set with rules >= 9 (same wire as 3).
 */
export interface RunRecording {
  v: 2 | 3 | 4
  setId?: string
  /** Course generator revision the run was played on. Absent means revision 1 (gameplay v2 before varied cash). */
  course?: number
  startWallet: number
  seed: number
  role: Role
  cityId: string
  mapThemeId: string
  cosmetics: Record<Slot, string>
  durationTicks: number
  inputs: [number, Action][]
  result: Role
  meta: { rating: number; depth: number }
}
/** Simulation notifications. */
export interface Events {
  nearMiss: Role
  bribe: number
  help: boolean
  /** Rules 6: a grandmother (true) or a woman (false) stopped the chaser. Sent by the run loop, not the simulation. */
  stopped: boolean
  distanceChanged: {
    gap: number
    previous: number
    metres: number
    wallet: number
    price: number
    taken: number
    hit: boolean
    tick: number
    /** Rules 9 only (absent before): the local role's meter, combo and whether its sprint or lunge is active. */
    energy?: number
    combo?: number
    dashing?: boolean
    /** Rules 9 only: whether the local role's shield (runner) or magnet (runner) is active. */
    shield?: boolean
    magnet?: boolean
  }
  /** Rules 9: a sprint (runner) or a lunge (chaser) started. */
  dash: Role
  /** Rules 9: a role took a pickup (`id`: shield, magnet or radio). */
  pickup: { role: Role; id: string }
  /** Rules 9: a shield absorbed a hit of this role. */
  absorbed: Role
  caught: undefined
  runEnded: Role
}
/** Per-run synchronous dispatcher. Release with the run. */
export class Bus {
  private listeners: { [K in keyof Events]: Set<(event: Events[K]) => void> } = {
    nearMiss: new Set(),
    bribe: new Set(),
    help: new Set(),
    stopped: new Set(),
    distanceChanged: new Set(),
    caught: new Set(),
    runEnded: new Set(),
    dash: new Set(),
    pickup: new Set(),
    absorbed: new Set(),
  }
  /** Subscribe. Returns a function that unsubscribes. */
  on<K extends keyof Events>(name: K, callback: (event: Events[K]) => void) {
    const set = this.listeners[name]
    set.add(callback)
    return () => set.delete(callback)
  }
  /** Call every subscriber of the event in order. */
  emit<K extends keyof Events>(name: K, event: Events[K]) {
    this.listeners[name]?.forEach((fn) => fn(event))
  }
}
