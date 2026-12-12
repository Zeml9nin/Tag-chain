import { config } from './config'
import type { Bus, Role } from './types'
const c = config.camera
/** Real-time orbit clock independent of the fixed simulation clock. */
export class CameraDirector {
  private elapsed: number = c.duration
  private cooldown = 0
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
  update(seconds: number) {
    this.cooldown = Math.max(0, this.cooldown - seconds)
    this.elapsed = Math.min(c.duration, this.elapsed + seconds)
  }
  get active() {
    return this.elapsed < c.duration
  }
  get angle() {
    const t = this.elapsed / c.duration
    return this.active ? 2 * Math.PI * t * t * (3 - 2 * t) : 0
  }
  get scale() {
    const t = Math.min(1, (this.elapsed / c.duration) * 8, (1 - this.elapsed / c.duration) * 8)
    return 1 - (1 - c.slow) * t * t * (3 - 2 * t)
  }
}
