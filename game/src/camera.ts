import { config } from './config'
import type { Bus, Role } from './types'
const c = config.camera
/** Real-time orbit independent of the fixed simulation clock. */
export class CameraDirector {
  /** Seconds the current turn takes (`duration`, or `final` for the turn at the end of the run). */
  private length: number = c.duration
  private elapsed: number = c.duration
  /** Seconds since the last orbit started (large at the start: the first event may orbit). */
  private since = Infinity
  private completed = false
  /**
   * Rare by design: the player's own near miss and a helper stopping an officer start a turn at most every
   * `cooldown` seconds, a bribe at most every `major` seconds, and the end of the run always starts the final turn
   * (unless one is already playing). Only the runner's camera orbits.
   */
  constructor(bus: Bus, role: Role, reduced: boolean) {
    if (reduced || role !== 'runner') return
    const trigger = (wait: number, length: number = c.duration) => {
      if (this.active || this.since < wait) return
      this.length = length
      this.elapsed = 0
      this.since = 0
    }
    bus.on('nearMiss', (who) => {
      if (who === role) trigger(c.cooldown)
    })
    bus.on('help', () => trigger(c.cooldown))
    bus.on('bribe', () => trigger(c.major))
    bus.on('runEnded', () => trigger(0, c.final))
  }
  /** Elapsed wall time, unaffected by slow motion. */
  update(seconds: number) {
    this.since += seconds
    this.completed = this.active && this.elapsed + seconds >= this.length
    this.elapsed = Math.min(this.length, this.elapsed + seconds)
  }
  /** Whether the final screen must wait. */
  get active() {
    return this.elapsed < this.length
  }
  /** Smooth full turn in radians. */
  get angle() {
    const t = this.elapsed / this.length
    return this.active || this.completed ? 2 * Math.PI * t * t * (3 - 2 * t) : 0
  }
  /** Smooth ramps at each end. */
  get scale() {
    const t = Math.min(1, (this.elapsed / this.length) * 8, (1 - this.elapsed / this.length) * 8)
    return 1 - (1 - c.slow) * t * t * (3 - 2 * t)
  }
}
