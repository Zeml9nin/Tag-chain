import { config as c, limit } from './config'
import { generate, pose, type Item } from './world'
import type { Action, Events, Role } from './types'
/** Course encounters shared by both roles. */
export type { Item } from './world'
/** Build the current straight street segment. */
export const course = generate
/** State at a tick boundary. */
export function actor(z: number, wallet = 0) {
  return { z, wallet, lane: 0, next: 0, hit: 0, taken: 0 }
}
/** Independent progress through a shared course. */
export type Actor = ReturnType<typeof actor>
/** Supply both authors' starting balances when replaying. */
export function initial(runner = 0, chaser = 0) {
  return {
    runner: actor(c.lead, runner),
    chaser: actor(0, chaser),
    tick: 0,
    result: null as Role | null,
    price: Number(c.bribe),
    immuneUntil: 0,
  }
}
/** Strict proximity at one tick. */
export function caught(a: Actor, b: Actor) {
  return a.lane === b.lane && Math.abs(a.z - b.z) < c.catchDistance
}
type Emit = <K extends keyof Events>(name: K, data: Events[K]) => void
/** Mutate a private actor copy. Passing a row consumes it even after a setback. */
export function advance(a: Actor, role: Role, actions: Action[], items: Item[], emit: Emit, tick: number) {
  if (a.hit) a.hit--
  for (const action of actions) {
    if (action === 'L') a.lane = Math.max(-1, a.lane - 1)
    if (action === 'R') a.lane = Math.min(1, a.lane + 1)
  }
  a.z += c.speed[role] / c.hz
  while (a.next < items.length && items[a.next].z <= a.z + 1e-9) {
    const item = items[a.next++]
    if (item.obstacle.kind === 'cash') {
      if (role === 'runner' && item.lane === a.lane) a.wallet += c.bundle
      continue
    }
    const { lane, open } = pose(item, tick)
    if (open) continue
    if (lane === a.lane) {
      a.z -= c.penalty
      a.hit = c.hitTicks
    } else if (Math.abs(lane - a.lane) === 1) emit('nearMiss', role)
  }
}
/** Pure 60 Hz transition. Event delivery happens after both actors have moved. */
export function step(
  state: ReturnType<typeof initial>,
  items: Item[],
  inputs: Record<Role, Action[]>,
  role: Role = 'runner',
) {
  const events: ((emit: Emit) => void)[] = []
  const emit: Emit = (name, data) => events.push((send) => send(name, data))
  if (state.result) return { state, events }
  const tick = state.tick + 1,
    runner = { ...state.runner },
    chaser = { ...state.chaser }
  let { price, immuneUntil } = state
  for (const item of items)
    if (item.strike === tick) emit('help', item.helper?.id === 'scarf' || item.helper?.id === 'beret')
  advance(runner, 'runner', inputs.runner, items, emit, tick)
  advance(chaser, 'chaser', inputs.chaser, items, emit, tick)
  let result: Role | null = null
  const crossed = (state.runner.z - state.chaser.z) * (runner.z - chaser.z) < 0
  if (tick >= immuneUntil && (caught(runner, chaser) || (crossed && runner.lane === chaser.lane))) {
    if (runner.wallet >= price) {
      runner.wallet -= price
      chaser.wallet += price
      chaser.taken += price
      immuneUntil = tick + c.grace * c.hz
      chaser.z -= c.setback * c.speed.chaser
      emit('bribe', price)
      price *= 2
    } else {
      result = 'chaser'
      emit('caught', undefined)
    }
  }
  const a = role === 'runner' ? runner : chaser
  emit('distanceChanged', {
    gap: Math.abs(runner.z - chaser.z),
    previous: Math.abs(state.runner.z - state.chaser.z),
    metres: Math.max(0, a.z - (role === 'runner' ? c.lead : 0)),
    wallet: a.wallet,
    price,
    taken: chaser.taken,
    hit: a.hit > 0,
    tick,
  })
  if (!result && tick >= limit) result = 'runner'
  if (result) emit('runEnded', result)
  return { state: { runner, chaser, tick, result, price, immuneUntil }, events }
}
