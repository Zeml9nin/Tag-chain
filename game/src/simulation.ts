import { config as c, limit } from './config'
import { content } from './content'
import type { Obstacle } from './registry'
import type { Action, Events, Role } from './types'
/** An absent obstacle denotes a coin. */
export interface Item {
  z: number
  lane: number
  obstacle?: Obstacle
}
/** Generate once for both roles. The course depends on the seed only, never on the city theme. */
export function course(seed: number) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const weights = Object.entries(c.course)
  const total = weights.reduce((sum, [, w]) => sum + w, 0)
  const items: Item[] = []
  for (let z = c.firstRow; z < c.seconds * Math.max(...Object.values(c.speed)) + c.lead + 50; z += c.row) {
    const safe = Math.floor(random() * 3) - 1
    for (let lane = -1; lane <= 1; lane++) {
      if (lane === safe) continue
      let n = random() * total
      const [id] = weights.find(([, w]) => (n -= w) < 0)!
      items.push({ z, lane, obstacle: content.obstacles.get(id) })
    }
    for (let i = 0; i < c.coinsPerRow; i++) items.push({ lane: safe, z: z + c.coinSpacing * i })
  }
  return items
}
/** State measured at a tick boundary. */
export function actor(z: number) {
  return { z, lane: 0, coins: 0, next: 0, move: '' as '' | 'J' | 'S', remaining: 0, hit: 0 }
}
/** Independent progress through a shared course. */
export type Actor = ReturnType<typeof actor>
/** Initial state. */
export function initial() {
  return { runner: actor(c.lead), chaser: actor(0), tick: 0, result: null as Role | null }
}
/** Exact strict threshold, regardless of pose. */
export function caught(a: Actor, b: Actor) {
  return a.lane === b.lane && Math.abs(a.z - b.z) < c.catchDistance
}
type Emit = <K extends keyof Events>(name: K, data: Events[K]) => void
/** Advance an isolated actor. A collision costs distance once, without retrying the row. */
export function advance(a: Actor, role: Role, actions: Action[], items: Item[], emit: Emit) {
  if (a.remaining && !--a.remaining) a.move = ''
  if (a.hit) a.hit--
  for (const action of actions) {
    if (action === 'L') a.lane = Math.max(-1, a.lane - 1)
    else if (action === 'R') a.lane = Math.min(1, a.lane + 1)
    else if (!a.move) {
      a.move = action
      a.remaining = c.moveTicks
    }
  }
  a.z += c.speed[role] / c.hz
  while (a.next < items.length && items[a.next].z <= a.z) {
    const item = items[a.next++]
    if (item.lane !== a.lane) continue
    if (!item.obstacle) a.coins++
    else if (item.obstacle.requires === a.move) emit('obstacleCleared', { role, special: item.obstacle.special })
    else {
      a.z -= c.penalty
      a.hit = c.hitTicks
    }
  }
}
/** Pure transition. Events are returned so subscribers cannot alter the tick. */
export function step(
  state: ReturnType<typeof initial>,
  items: Item[],
  inputs: Record<Role, Action[]>,
  role: Role = 'runner',
) {
  const events: ((emit: Emit) => void)[] = []
  const emit: Emit = (name, data) => events.push((send) => send(name, data))
  if (state.result) return { state, events }
  const runner = { ...state.runner },
    chaser = { ...state.chaser },
    tick = state.tick + 1
  const previous = Math.abs(runner.z - chaser.z)
  advance(runner, 'runner', inputs.runner, items, emit)
  advance(chaser, 'chaser', inputs.chaser, items, emit)
  const player = role === 'runner' ? runner : chaser
  emit('distanceChanged', {
    gap: Math.abs(runner.z - chaser.z),
    previous,
    metres: player.z - (role === 'runner' ? c.lead : 0),
    coins: player.coins,
    tick,
  })
  let result: Role | null = null
  // Passing through each other in one tick (e.g. a collision setback) also counts as a touch.
  const crossed = (state.runner.z - state.chaser.z) * (runner.z - chaser.z) < 0
  if (caught(runner, chaser) || (crossed && runner.lane === chaser.lane)) {
    result = 'chaser'
    emit('caught', undefined)
  } else if (tick >= limit) result = 'runner'
  if (result) emit('runEnded', result)
  return { state: { runner, chaser, tick, result }, events, previous }
}
