// Touch UX: the swipe recogniser, the vibration setting and events, and the first-run hint flag.
import { expect, it } from 'vitest'
import { Swipe, flick } from '../src/input'
import { config } from '../src/config'
import { canVibrate, haptics, hapticsKey, patterns, readHaptics, setHaptics, writeHaptics } from '../src/haptics'
import { Hints, hintsDue, hintsKey, markHints, resetHints } from '../src/hints'
import { Bus, type Action } from '../src/types'

const recogniser = () => {
  const sent: Action[] = []
  return { sent, swipe: new Swipe((a) => sent.push(a)) }
}
const memory = (init: Record<string, string> = {}) => {
  const data = { ...init }
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  }
}

it('decides a swipe on the move that crosses the threshold, once per touch', () => {
  const { sent, swipe } = recogniser()
  swipe.down(1, 200, 500, 0)
  swipe.move(1, 200 + config.swipe - 1, 502)
  expect(sent).toEqual([])
  swipe.move(1, 200 + config.swipe, 502)
  expect(sent).toEqual(['R'])
  // Further moves and the release of the same touch add nothing.
  swipe.move(1, 300, 502)
  swipe.move(1, 100, 502)
  swipe.up(1, 100, 502, 900)
  expect(sent).toEqual(['R'])
  swipe.down(2, 200, 500, 1000)
  swipe.move(2, 200 - config.swipe - 4, 490)
  expect(sent).toEqual(['R', 'L'])
})

it('counts a quick short flick on release, but not a slow or vertical one', () => {
  const { sent, swipe } = recogniser()
  swipe.down(1, 200, 500, 0)
  swipe.move(1, 200 + flick.px, 501)
  swipe.up(1, 200 + flick.px, 501, flick.ms)
  expect(sent).toEqual(['R'])
  swipe.down(2, 200, 500, 1000)
  swipe.up(2, 200 - flick.px, 500, 1000 + flick.ms + 1)
  swipe.down(3, 200, 500, 2000)
  swipe.up(3, 200 - flick.px + 1, 500, 2050)
  swipe.down(4, 200, 500, 3000)
  swipe.move(4, 203, 500 - config.swipe)
  swipe.up(4, 230, 480, 3050)
  expect(sent).toEqual(['R'])
  // A release far enough away counts even without move events or after a slow drag.
  swipe.down(5, 200, 500, 4000)
  swipe.up(5, 200 - config.swipe, 505, 6000)
  expect(sent).toEqual(['R', 'L'])
})

it('keeps a swipe from the screen edge when the phone cancels the touch', () => {
  const { sent, swipe } = recogniser()
  // From the left edge inward past the threshold: decided on the move like any other swipe.
  swipe.down(1, 2, 400, 0)
  swipe.move(1, 2 + config.swipe, 404)
  expect(sent).toEqual(['R'])
  // From the right edge, the back gesture takes it after a short move: the cancel still gives the lane change, from
  // the last point seen (the cancel's own coordinates may be zero), with no time limit.
  swipe.down(2, 410, 400, 1000)
  swipe.move(2, 410 - flick.px - 2, 402)
  swipe.up(2, 0, 0, 1900, true)
  expect(sent).toEqual(['R', 'L'])
  // A tap or a tiny move that is cancelled does nothing; a vertical one (home gesture) neither.
  swipe.down(3, 200, 880, 2000)
  swipe.move(3, 204, 860)
  swipe.up(3, 0, 0, 2100, true)
  swipe.down(4, 3, 400, 3000)
  swipe.move(4, 8, 400)
  swipe.up(4, 0, 0, 3100, true)
  expect(sent).toEqual(['R', 'L'])
})

it('follows the newest finger and ignores events of other pointers', () => {
  const { sent, swipe } = recogniser()
  swipe.down(1, 100, 500, 0)
  swipe.down(2, 300, 500, 10)
  swipe.move(1, 100 + 3 * config.swipe, 500)
  swipe.up(1, 100 + 3 * config.swipe, 500, 50)
  expect(sent).toEqual([])
  swipe.move(2, 300 - config.swipe, 500)
  expect(sent).toEqual(['L'])
})

it('persists the vibration switch, on by default, and hides it without the API', () => {
  expect(readHaptics(memory())).toBe(true)
  expect(readHaptics(undefined)).toBe(true)
  const store = memory()
  writeHaptics(store, false)
  expect(store.data[hapticsKey]).toBe('off')
  expect(readHaptics(store)).toBe(false)
  writeHaptics(store, true)
  expect(readHaptics(store)).toBe(true)
  const broken = { getItem: () => { throw Error('denied') } }
  expect(readHaptics(broken)).toBe(true)
  expect(canVibrate({})).toBe(false)
  expect(canVibrate({ vibrate: () => true })).toBe(true)
})

it('vibrates on run events for the local role only, the stronger pattern first', () => {
  setHaptics(true)
  const bus = new Bus()
  const got: unknown[] = []
  let t = 0
  haptics(bus, 'runner', (p) => (got.push(p), true), () => t)
  const tick = (wallet: number, hit = false) =>
    bus.emit('distanceChanged', { gap: 5, previous: 5, metres: 1, wallet, price: 1000, taken: 0, hit, tick: 1 })
  tick(0)
  expect(got).toEqual([])
  t = 100
  tick(100)
  expect(got).toEqual([patterns.cash])
  t = 200
  bus.emit('nearMiss', 'chaser')
  expect(got.length).toBe(1)
  // Same tick: a near miss, then the hit; the hit replaces it. A second hit tick does not buzz again.
  t = 300
  bus.emit('nearMiss', 'runner')
  tick(100, true)
  tick(100, true)
  expect(got.slice(1)).toEqual([patterns.nearMiss, patterns.hit])
  t = 400
  bus.emit('bribe', 1000)
  tick(0)
  t = 500
  bus.emit('caught', undefined)
  expect(got.slice(3)).toEqual([patterns.bribe, patterns.catch])
  // Switched off: nothing.
  setHaptics(false)
  t = 600
  bus.emit('caught', undefined)
  expect(got.length).toBe(5)
  setHaptics(true)
})

it('shows first-run hints once per role until the player asks again', () => {
  const store = memory()
  expect(hintsDue(store, 'runner')).toBe(true)
  markHints(store, 'runner')
  markHints(store, 'runner')
  expect(store.data[hintsKey]).toBe('runner')
  expect(hintsDue(store, 'runner')).toBe(false)
  expect(hintsDue(store, 'chaser')).toBe(true)
  markHints(store, 'chaser')
  expect(hintsDue(store, 'chaser')).toBe(false)
  resetHints(store)
  expect(hintsDue(store, 'runner') && hintsDue(store, 'chaser')).toBe(true)
  // Storage refused: no hints rather than hints on every run.
  expect(hintsDue({ getItem: () => { throw Error('denied') } }, 'runner')).toBe(false)
})

it('steps hints by tick: the control hint goes on the first lane change, the rest after their time', () => {
  const h = new Hints(3, 210)
  expect(h.at(0)).toBe(0)
  expect(h.at(100)).toBe(0)
  h.acted()
  expect(h.at(101)).toBe(1)
  // Swiping does not skip the rule hints.
  h.acted()
  expect(h.at(200)).toBe(1)
  expect(h.at(311)).toBe(2)
  expect(h.at(520)).toBe(2)
  expect(h.at(521)).toBe(-1)
  const idle = new Hints(3, 210)
  idle.at(0)
  expect(idle.at(210)).toBe(1)
  expect(new Hints(0).at(0)).toBe(-1)
})
