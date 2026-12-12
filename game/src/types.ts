/** A recording always keeps its author's role. */
export type Role = 'runner' | 'chaser'
/** Zero-based tick actions, in arrival order. */
export type Action = 'L' | 'R' | 'J' | 'S'
/** Equipment and behaviour choices. */
export type Slot = 'cap' | 'outfit' | 'shoes' | 'reaction' | 'dance'
/** Portable input-only format. Result names the winning role. */
export interface RunRecording {
  v: 1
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
  obstacleCleared: { role: Role; special: boolean }
  distanceChanged: { gap: number; previous: number; metres: number; coins: number; tick: number }
  caught: undefined
  runEnded: Role
}
/** Per-run synchronous dispatcher. Release with the run. */
export class Bus {
  private listeners: { [K in keyof Events]: Set<(event: Events[K]) => void> } = {
    obstacleCleared: new Set(),
    distanceChanged: new Set(),
    caught: new Set(),
    runEnded: new Set(),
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
