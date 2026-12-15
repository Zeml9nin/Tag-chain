import { afterEach, expect, it } from 'vitest'
import * as T from 'three'
import { crowd, crowdProbe, vanClear, vanReach, vanState } from '../src/crowd'
import { frame } from '../src/path'
import { Route, length, type Van } from '../src/routes'
import { config as c } from '../src/config'

afterEach(() => {
  crowdProbe.on = null
})
/** The first vans of a set's routes (city-5 timing, or city-6 with the rules 6 timing), with their officers. */
function vans(count: number, set = 'city-5') {
  const out: { route: Route; van: Van }[] = []
  for (let seed = 1; seed < 60 && out.length < count; seed++) {
    const route = new Route(seed, set)
    for (let i = 3; i < 40; i++) {
      route.focus(i * length)
      const v = route.at(i).van
      if (v && v.officers.length) {
        out.push({ route, van: v })
        break
      }
    }
  }
  return out
}
/** Stand-in for the instanced near crowd: accepts people up to the real capacity (7 medium, 5 max). */
function nearBatch(capacity: number) {
  let used = 0
  return {
    capacity,
    begin() {
      used = 0
    },
    end() {},
    put() {
      return used < capacity && ++used > 0
    },
  }
}
const fleet = { begin() {}, car() {}, van() {}, end() {}, room: () => 16 }

it('every van officer is drawn in each frame from the door to his post, by one figure, on every tier (city-5 and city-6 timing)', () => {
  const list = [...vans(4), ...vans(4, 'city-6')]
  expect(list.length).toBe(8)
  for (const tier of ['lite', 'medium', 'max']) {
    const photo = tier !== 'lite'
    for (const { route, van } of list) {
      const draw = crowd(new T.Scene(), route, photo, undefined, undefined, undefined, tier)
      const near = nearBatch(tier === 'max' ? 5 : 7) as unknown as Parameters<typeof draw>[5]
      const seeds = van.officers.map((o) => route.seed + Math.round(o.z * 100))
      const last = Math.max(...van.officers.map((o) => o.enter!))
      for (let tick = van.open; tick <= last + 60; tick += 3) {
        // The runner at his nominal (earliest) distance for this tick; the camera 5.7 m behind him.
        const z = c.lead + (tick * c.speed.runner) / c.hz
        if (van.z - z > vanReach) continue
        route.focus(z)
        const path = frame(route, z)
        const eye = path(0, z - 5.7),
          runner = path(0, z)
        const seen = new Map<number, string[]>()
        crowdProbe.on = (seed, how) => {
          if (seeds.includes(seed)) seen.set(seed, [...(seen.get(seed) ?? []), how])
        }
        draw(z, 0, tick, eye, photo ? fleet : undefined, near, { x: runner.x, z: runner.z })
        crowdProbe.on = null
        for (const [n, o] of van.officers.entries()) {
          if (tick < o.from!.tick || o.z < z - 6) continue
          const how = seen.get(seeds[n]) ?? []
          const where = `${tier} seed ${route.seed} officer ${n} tick ${tick} (doors ${van.open}, post at ${o.enter})`
          // Exactly one figure, never none (a vanish) and never two.
          expect(how.length, where).toBe(1)
          // Medium and Max: the instanced near figure or its matched far figure, never the block figure
          // that would change his look on the way ('eye': the camera passes through him, nothing to draw).
          if (photo) expect(['near', 'far', 'eye'], where + ' ' + how[0]).toContain(how[0])
          else expect(how[0], where).not.toBe('near')
        }
      }
    }
  }
})
it('no walker, jogger or officer is drawn inside the van body while it rolls in and stands (every tier)', () => {
  const list = [...vans(4), ...vans(4, 'city-6')]
  let checked = 0
  for (const tier of ['lite', 'medium', 'max']) {
    const photo = tier !== 'lite'
    for (const { route, van } of list) {
      const draw = crowd(new T.Scene(), route, photo, undefined, undefined, undefined, tier)
      const near = nearBatch(64) as unknown as Parameters<typeof draw>[5]
      for (let tick = van.roll; tick <= van.open + 240; tick += 4) {
        const state = vanState(van, tick)!
        for (const back of [12, 30]) {
          const z = van.z - back
          route.focus(z)
          const path = frame(route, z)
          const eye = path(0, z - 5.7),
            runner = path(0, z)
          const inside: string[] = []
          crowdProbe.on = (seed, how, x, d) => {
            checked++
            // A person is about 0.5 m across: his centre keeps 0.25 m off the body.
            if (how !== 'eye' && Math.abs(x - state.x) < vanClear.x + 0.25 && Math.abs(d - van.z) < vanClear.z + 0.25)
              inside.push(`seed ${seed} at ${x.toFixed(2)}, ${(d - van.z).toFixed(2)}`)
          }
          draw(z, 0, tick, eye, photo ? fleet : undefined, near, { x: runner.x, z: runner.z })
          crowdProbe.on = null
          expect(inside, `${tier} route ${route.seed} van x ${state.x.toFixed(2)} tick ${tick - van.roll} after roll`).toEqual([])
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(1000)
})
