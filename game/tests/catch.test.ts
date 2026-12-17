import { expect, it } from 'vitest'
import { config as c } from '../src/config'
import { steer } from '../src/bot'
import { initial, step } from '../src/simulation'
import { Route } from '../src/routes'
import { opponent, scriptedRecordings } from '../src/recordings'

it('a scripted chaser tags a clean broke runner instead of falling away', () => {
  // The open-loop chaser recording drifted into obstacles against a runner who never missed a row:
  // the gap blew out past 100 m, the chaser left the view and the danger meter hit 0, with no tag.
  const rec = scriptedRecordings().find((r) => r.role === 'chaser' && r.seed === 3)!
  const route = new Route(rec.seed, rec.setId!)
  const read = opponent(rec, route)
  let s = initial()
  let closest = Infinity
  while (!s.result && s.tick < 8 * 60 * c.hz) {
    // Cash taken this tick cannot reach the bribe, so a touch is a tag.
    s.runner.wallet = 0
    closest = Math.min(closest, s.runner.z - s.chaser.z)
    s = step(s, route, { runner: steer(s.runner, 'runner', route, s.tick + 1), chaser: read(s) }).state
  }
  expect(s.result).toBe('chaser')
  expect(closest).toBeLessThan(c.catchDistance + 2)
  expect(s.runner.z - s.chaser.z).toBeLessThan(20)
})

it('drawing level or a same-lane catch on an empty wallet is a tag, not a setback', () => {
  const route = new Route(4, 'city-8')
  const level = initial()
  level.tick = 900
  // lastZ ahead of both so a row cannot knock the chaser back before the touch is judged.
  level.runner = { ...level.runner, z: 180, lane: 1, wallet: 0, lastZ: 1e9 }
  level.chaser = { ...level.chaser, z: 180, lane: -1, lastZ: 1e9 }
  const before = level.chaser.z
  const drawn = step(level, route, { runner: [], chaser: [] })
  const names: string[] = []
  drawn.events.forEach((send) => send((name) => names.push(name)))
  expect(drawn.state.result).toBe('chaser')
  expect(names).toContain('caught')
  expect(drawn.state.chaser.z).toBeGreaterThan(before)
  const close = initial()
  close.runner = { ...close.runner, z: 12, lane: 0, wallet: 0 }
  close.chaser = { ...close.chaser, z: 12 - 0.4, lane: 0 }
  const tagged = step(close, [], { runner: [], chaser: [] })
  expect(tagged.state.result).toBe('chaser')
  expect(tagged.state.chaser.z).toBeGreaterThan(close.chaser.z)
})
