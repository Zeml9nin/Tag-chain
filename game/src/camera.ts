import { config } from './config'
import type { Bus, Role } from './types'
const c = config.camera
/** Real-time orbit clock independent of the fixed simulation clock. */
export class CameraDirector {
  private elapsed: number = c.duration
  private cooldown = 0
  /** Subscribe to the run bus. Does nothing for the chaser or when camera motion is reduced. */
  constructor(bus: Bus, role: Role, reduced: boolean) {
    if (reduced || role !== 'runner') return
    const trigger = () => {
      if (this.cooldown > 0) return
      this.elapsed = 0
      this.cooldown = c.cooldown
    }
    bus.on('obstacleCleared', (e) => {
      if (e.role === 'runner' && e.special) trigger()
    })
    bus.on('distanceChanged', (e) => {
      if (e.previous - e.gap >= c.sharp || (e.previous > c.close && e.gap <= c.close)) trigger()
    })
    bus.on('caught', trigger)
  }
  /** Advance the orbit and cooldown by real seconds. */
  update(seconds: number) {
    this.cooldown = Math.max(0, this.cooldown - seconds)
    this.elapsed = Math.min(c.duration, this.elapsed + seconds)
  }
  /** True while an orbit is playing. */
  get active() {
    return this.elapsed < c.duration
  }
  /** Orbit angle in radians, 0 when idle. */
  get angle() {
    const t = this.elapsed / c.duration
    return this.active ? 2 * Math.PI * t * t * (3 - 2 * t) : 0
  }
  /** Simulation time scale: eases to the slow-motion value during an orbit, 1 otherwise. */
  get scale() {
    const t = Math.min(1, (this.elapsed / c.duration) * 8, (1 - this.elapsed / c.duration) * 8)
    return 1 - (1 - c.slow) * t * t * (3 - 2 * t)
  }
}
