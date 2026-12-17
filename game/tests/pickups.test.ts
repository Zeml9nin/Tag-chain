import { it, expect } from 'vitest'
import { Route, sets, length, stages9, pickupLaw, stageIndex } from '../src/routes'
import { scriptedRecordings, opponent, create } from '../src/recordings'
import { playback } from '../src/playback'
import { config as c, pickup9 } from '../src/config'
import { actor, advance, blocks, bundleValue, initial, step, pressureAt, type Actor } from '../src/simulation'
import { autopilot, steer } from '../src/bot'
import { content } from '../src/content'
import type { Item } from '../src/world'
import type { Role } from '../src/types'

const quiet = () => {}
/** A city-9 route whose only encounters are `rows` (ascending z), so a test controls every pickup and hit. */
function lab(rows: Item[] = []) {
  const route = new Route(1, 'city-9')
  route.ahead = (z, consumed) => rows.find((it) => it.z > consumed && it.z >= z - 1e-8)
  return route
}
const put = (id: string, z: number, lane = 0): Item => ({ z, lane, obstacle: content.obstacles.get(id) })
/** Move `a` over the next encounter on `tick` (it stands just ahead), as `advance` does on a live run. */
function meet(a: Actor, role: Role, route: Route, item: Item, tick: number, emit: Parameters<typeof advance>[4] = quiet) {
  a.z = item.z - 0.05
  advance(a, role, [], route, emit, tick)
}
/** Every item of the first `sections` sections of a seed on a set (each section once, in z order). */
function sectionsOf(seed: number, set: string, sections = 40) {
  const route = new Route(seed, set)
  const out: { i: number; items: Item[] }[] = []
  for (let i = 0; i < sections; i++) {
    route.focus(i * length)
    out.push({ i, items: route.at(i).items.slice() })
  }
  return out
}

it('registry: shield and magnet for the runner, radio for the chaser; a pickup never blocks anyone', () => {
  expect(['shield', 'magnet', 'radio'].map((id) => [content.obstacles.get(id).kind, content.obstacles.get(id).for])).toEqual([
    ['power', 'runner'],
    ['power', 'runner'],
    ['power', 'chaser'],
  ])
  for (const id of ['shield', 'magnet', 'radio'])
    for (const role of ['runner', 'chaser'] as const) for (const rules of [1, 5, 9]) expect(blocks(put(id, 50), role, rules)).toBe(false)
  expect(sets.get('city-9').pickups).toBe(pickup9)
  expect(pickup9).toEqual({ shield: 900, magnet: 600, radio: 500 })
  // F11: tables with pickups keep at most 8 rows, so row salts (50 + row * 100 + n) never reach the pickup salts 900-904.
  for (const st of stages9) expect(Math.ceil(st.rows)).toBeLessThanOrEqual(8)
})

it('placement law (F5): +3 m from the half slot, no two items share a z, clear of rows and people, lanes stay free; rules 9 only', () => {
  const spacing = (c.speed.runner * 120 * c.bundle) / 1000
  const count = { runner: 0, chaser: 0 }
  for (let seed = 0; seed < 50; seed++) {
    const route = new Route(seed, 'city-9')
    const zs = new Set<number>()
    for (const { i, items } of sectionsOf(seed, 'city-9')) {
      for (let k = 1; k < items.length; k++) expect(items[k].z).toBeGreaterThan(items[k - 1].z)
      for (const it of items) {
        expect(zs.has(it.z), `seed ${seed} z ${it.z}`).toBe(false)
        zs.add(it.z)
        if (it.obstacle.kind !== 'power') continue
        const role = it.obstacle.for!
        count[role]++
        // Runner pickups 3 m after a half slot, the radio 3 m before one; in the lanes.
        const half = (it.z - c.lead + (role === 'runner' ? -pickupLaw.offset : pickupLaw.offset)) / spacing - 0.5
        expect(Math.abs(half - Math.round(half))).toBeLessThan(1e-9)
        expect([-1, 0, 1]).toContain(it.lane)
        // Only where the stage has them (no radio before section 12).
        const st = stages9[stageIndex(stages9, i)]
        expect(role === 'runner' ? st.power : st.radio).toBeGreaterThan(0)
        // Nothing but a bundle within 3 m: the token never stands in a row or a person, and its lane is free at its z.
        for (const other of items)
          if (other !== it && other.obstacle.kind !== 'cash') expect(Math.abs(other.z - it.z)).toBeGreaterThanOrEqual(pickupLaw.clear)
        // Each section keeps a reachable free lane: a pickup blocks neither role.
        for (const r of ['runner', 'chaser'] as const) expect(blocks(it, r, route.rules)).toBe(false)
      }
    }
  }
  expect(count.runner).toBeGreaterThan(50 * 40 * 0.15)
  expect(count.chaser).toBeGreaterThan(50 * 28 * 0.1)
  // No pickup on rules <= 8, and no pickup law there.
  for (let n = 1; n <= 8; n++) {
    expect(new Route(2, 'city-' + n).pickups).toBeUndefined()
    for (const seed of [2, 5]) for (const { items } of sectionsOf(seed, 'city-' + n, 30)) expect(items.some((it) => it.obstacle.kind === 'power')).toBe(false)
  }
})

it('pickups are deterministic by seed, in any order of section access', () => {
  const of = (seed: number) => JSON.stringify(sectionsOf(seed, 'city-9').map((s) => s.items.filter((it) => it.obstacle.kind === 'power')))
  expect(of(4)).toBe(of(4))
  expect(of(4)).not.toBe(of(5))
  // Backwards through the ring gives the same sections.
  const route = new Route(4, 'city-9')
  const back: string[] = []
  for (let i = 39; i >= 0; i--) {
    route.focus(i * length)
    back[i] = JSON.stringify(route.at(i).items.filter((it) => it.obstacle.kind === 'power'))
  }
  expect(JSON.stringify(back.map((s) => JSON.parse(s)))).toBe(of(4))
})

it('shield: absorbs exactly one hit within 900 ticks (no setback), then hits count again; it expires after 900 ticks', () => {
  const shield = put('shield', 40),
    first = put('leather', 60),
    second = put('navy', 80)
  const route = lab([shield, first, second])
  const a = actor(c.lead)
  const heard: string[] = []
  meet(a, 'runner', route, shield, 10, (name) => heard.push(name))
  expect([a.shieldUntil, heard]).toEqual([10 + 900, ['pickup']])
  meet(a, 'runner', route, first, 910, (name) => heard.push(name))
  expect([a.z, a.hit, a.knock, a.absorbed, a.shieldUntil]).toEqual([first.z - 0.05 + c.speed.runner / c.hz, 0, 0, 910, 0])
  expect(heard).toEqual(['pickup', 'absorbed'])
  meet(a, 'runner', route, second, 911)
  expect([a.hit, a.absorbed]).toEqual([c.hitTicks, 910])
  // Tick 901 after the pickup: expired, a normal hit.
  const b = actor(c.lead)
  meet(b, 'runner', route, shield, 10)
  meet(b, 'runner', route, first, 911)
  expect([b.hit, b.absorbed, b.shieldUntil]).toEqual([c.hitTicks, undefined, 910])
})

it('F3: a shielded hit resets `free` (the pressure starts again) although the runner loses nothing', () => {
  const officer = put('leather', 300)
  const route = lab([officer])
  Object.assign(route, { pressure: { rate: 0.005, cap: 0.02 } })
  const s = initial(0, 0)
  s.tick = 2000
  s.runner.z = officer.z - 0.05
  s.runner.shieldUntil = 2500
  s.chaser.z = 100
  const next = step(s, route, { runner: [], chaser: [] }).state
  expect([next.free, next.runner.absorbed, next.runner.hit, next.runner.shieldUntil]).toEqual([2001, 2001, 0, 0])
  expect(next.runner.z).toBeCloseTo(officer.z - 0.05 + c.speed.runner / c.hz, 9)
  expect(pressureAt(route, next)).toBe(0)
  expect(pressureAt(route, s)).toBeGreaterThan(0)
  // Without a shield the same hit costs the setback and resets `free` too.
  const bare = step({ ...s, runner: { ...s.runner, shieldUntil: undefined } }, route, { runner: [], chaser: [] }).state
  expect([bare.free, bare.runner.hit, bare.runner.absorbed]).toEqual([2001, c.hitTicks, undefined])
})

it('magnet: takes bundles in the next lane only while active (600 ticks); never two lanes away', () => {
  const law = new Route(1, 'city-9').dash!
  const take = (magnetUntil: number | undefined, lane: number, bundleLane: number, tick = 100) => {
    const b = put('bundle', 50, bundleLane),
      a = actor(c.lead)
    a.lane = lane
    a.magnetUntil = magnetUntil
    meet(a, 'runner', lab([b]), b, tick)
    return a.wallet
  }
  const v = bundleValue(0, law)
  expect([take(undefined, 0, 1), take(undefined, 0, 0)]).toEqual([0, v])
  expect([take(700, 0, 1, 700), take(700, 0, -1, 700), take(700, 1, 0, 700), take(700, 0, 1, 701)]).toEqual([v, v, v, 0])
  expect(take(700, -1, 1, 600)).toBe(0)
  // Taking the magnet sets 600 ticks; a chaser never takes it.
  const m = put('magnet', 30)
  const a = actor(c.lead),
    ch = actor(0)
  meet(a, 'runner', lab([m]), m, 50)
  meet(ch, 'chaser', lab([m]), m, 50)
  expect([a.magnetUntil, ch.magnetUntil]).toEqual([650, undefined])
})

it('radio: +500 energy for the chaser, capped at the meter max; only in its lane, only for the chaser', () => {
  const radio = put('radio', 30, 1)
  const fill = (role: Role, dashE: number, lane = 1) => {
    const a = actor(0)
    a.dashE = dashE
    a.lane = lane
    meet(a, role, lab([radio]), radio, 1)
    return a.dashE
  }
  // Tick 1 adds no fill energy (fill every 9 ticks), so the radio alone shows.
  expect([fill('chaser', 300), fill('chaser', 800), fill('chaser', 1000), fill('chaser', 300, 0), fill('runner', 300)]).toEqual([800, 1000, 1000, 300, 300])
})

it('bots take their own pickups like cash and ignore the other role\'s', () => {
  const at = (role: Role, id: string, lane: number) => {
    const a = actor(10)
    a.lastZ = 0
    return steer(a, role, lab([put(id, 13, lane)]), 1)
  }
  expect([at('runner', 'shield', 1), at('runner', 'magnet', -1), at('runner', 'radio', 1)]).toEqual([['R'], ['L'], []])
  expect([at('chaser', 'radio', 1), at('chaser', 'shield', 1), at('chaser', 'radio', 0)]).toEqual([['R'], [], []])
  // The autopilot chaser in his radio's lane stays there although the runner is in another lane.
  const s = initial(0, 0)
  Object.assign(s.chaser, { z: 10, lastZ: 0, lane: 1 })
  s.runner.lane = -1
  expect(autopilot(s, 'chaser', lab([put('radio', 13, 1)]))).toEqual([])
  expect(autopilot(s, 'chaser', lab([put('shield', 13, 1)]))[0]).toBe('L')
})

it('F2: a scripted city-9 runner takes pickups and still replays tick by tick against a live chaser', () => {
  const rec = scriptedRecordings(false, 'city-9').find((r) => r.role === 'runner')!
  const route = new Route(rec.seed, 'city-9'),
    a = actor(c.lead),
    made: string[] = []
  let taken = 0
  for (let tick = 0; tick < rec.durationTicks; tick++) {
    route.focus(a.z)
    const actions = autopilot({ ...initial(), runner: a, tick }, 'runner', route)
    advance(a, 'runner', actions, route, (name) => name === 'pickup' && taken++, tick + 1)
    made.push(JSON.stringify({ ...a, wallet: 0 }))
  }
  expect(taken).toBeGreaterThan(0)
  const chaser = create('chaser', rec)
  const items = new Route(rec.seed, 'city-9'),
    left = opponent(rec, items),
    right = opponent(chaser, items)
  let s = initial(rec.startWallet, chaser.startWallet),
    same = 0
  while (!s.result) {
    s = step(s, items, { runner: left(s), chaser: right(s) }).state
    if (s.tick <= rec.durationTicks && JSON.stringify({ ...s.runner, wallet: 0 }) === made[s.tick - 1]) same++
  }
  expect(same).toBe(Math.min(s.tick, rec.durationTicks))
  expect(playback(rec, chaser)).toEqual(s)
}, 60000)
