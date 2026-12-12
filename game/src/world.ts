import { config as c } from './config'
import { content } from './content'
import type { Obstacle } from './registry'

/** One encounter in the straight segment. Ticks are absolute, independent of either actor. */
export interface Item {
  z: number
  lane: number
  obstacle: Obstacle
  moves?: { tick: number; lane: number }[]
  strike?: number
  helper?: Obstacle
}
/** Lane, warning direction and remaining time of a pavement intervention. */
export function pose(item: Item, tick: number) {
  let lane = item.lane,
    lean = 0,
    slide = 0
  const warning = Math.ceil(c.warning * c.hz)
  for (const move of item.moves ?? []) {
    if (move.tick > tick) {
      if (move.tick - tick <= warning) lean = move.lane - lane
      break
    }
    slide = (lane - move.lane) * Math.max(0, 1 - (tick - move.tick) / 9)
    lane = move.lane
  }
  const age = tick - (item.strike ?? Infinity)
  return { lane, lean, slide, age, open: age >= 0 && age < c.stun * c.hz }
}
/** Fixed seed determines each officer's independent, adjacent sidesteps. */
export function generate(seed: number) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const items: Item[] = []
  const end = c.lead + c.seconds * c.speed.runner
  // Enforce the pace at every prefix, including runs ending early.
  const interval = (c.bundle * 120) / 1000
  for (let i = 1; i <= Math.floor(c.seconds / interval); i++) {
    const z = c.lead + interval * i * c.speed.runner
    items.push({ z, lane: Math.floor(random() * 3) - 1, obstacle: content.obstacles.get('bundle') })
  }
  const bundles = items.slice()
  let helpRow = 0
  for (let row = 0, z = c.firstRow; z < end + 10; row++, z += c.row) {
    if (row % 4 === 0) helpRow = row + Math.floor(random() * 4)
    const spot = bundles.some((b) => Math.abs(b.z - z) < 6) ? z - 7 : z
    const officer = content.obstacles.get(['leather', 'cap', 'navy'][Math.floor(random() * 3)])
    const lane = Math.floor(random() * 3) - 1
    const moves: NonNullable<Item['moves']> = []
    const item: Item = { z: spot, lane, obstacle: officer, moves }
    if (row === helpRow) {
      item.strike = Math.round(((spot - c.lead - 21) / c.speed.runner) * c.hz)
      item.helper = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][Math.floor(row / 4 + (seed % 4)) % 4])
    }
    let current = lane
    for (let tick = 45 + Math.floor(random() * 50); tick < c.seconds * c.hz; tick += 60 + Math.floor(random() * 55)) {
      if (item.strike !== undefined && tick >= item.strike - 80 && tick < item.strike + c.stun * c.hz + 40) continue
      current = current === 0 ? (random() < 0.5 ? -1 : 1) : 0
      moves.push({ tick, lane: current })
    }
    items.push(item)
  }
  return items.sort((a, b) => a.z - b.z)
}
