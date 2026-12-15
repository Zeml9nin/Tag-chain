import { expect, it } from 'vitest'
import * as T from 'three'
import { batch, blocker, carType, cars, scheme, size, stretch, wheelStretch } from '../src/visual/fleet'
import { sedan } from '../src/visual/vehicles'
import { crowd, kerbLimit } from '../src/crowd'
import { carriageway, crossHalf, kerbCars, kerbLane, pavementKerb, pavementRoad } from '../src/scenery'
import { Route, length, segments } from '../src/routes'

type Call = { key: number; x: number; z: number; yaw: number; travel: number; type: string; paint: number }
/** A stand-in for the fleet: records every car and holds as many as the real batch. */
function recorder(capacity = 16) {
  const calls: Call[] = []
  let used = 0
  return {
    calls,
    fleet: {
      begin() {
        used = 0
      },
      car(at: { x: number; z: number; yaw: number }, _y: number, yaw: number, travel: number, seed: number, key: number) {
        expect(used).toBeLessThan(capacity)
        used++
        const t = carType(seed, key)
        calls.push({ key, x: at.x, z: at.z, yaw: yaw + at.yaw, travel, type: t.id, paint: scheme(seed, key, t) })
      },
      van() {},
      end() {},
      room: () => capacity - used,
    },
  }
}
const far = { x: 1e4, z: 1e4 }
/** World direction of the model's front (-z in the model) for a yaw about +y. */
const front = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)]
const casts = new Map<string, ReturnType<typeof crowd>>()
function frameAt(route: Route, photo: boolean, tier: string, z: number, tick: number, capacity = 16) {
  route.focus(z)
  const id = route.seed + tier + photo
  if (!casts.has(id) || (casts.get(id) as unknown as { route?: Route }).route !== route) {
    const draw = crowd(new T.Scene(), route, photo, undefined, undefined, undefined, tier)
    casts.set(id, Object.assign(draw, { route }))
  }
  const draw = casts.get(id)!
  const r = recorder(capacity)
  draw(z, 0, tick, far, r.fleet)
  return r.calls
}

it('the car model faces -z: head lamps at the front, tail lamps at the back', () => {
  const g = sedan(true, 0xffffff, 1).build()
  const pos = g.getAttribute('position'),
    cell = g.getAttribute('cell'),
    color = g.getAttribute('color')
  let head = 0,
    tail = 0
  for (let i = 0; i < pos.count; i++) {
    if (cell.getX(i) !== 5) continue
    if (color.getX(i) > 2 * color.getY(i)) tail += Math.sign(pos.getZ(i))
    else head += Math.sign(pos.getZ(i))
  }
  expect(head).toBeLessThan(0)
  expect(tail).toBeGreaterThan(0)
})

it('cross traffic in both directions and road traffic in both lanes drive towards their own front, wheels rolling forward', () => {
  const seen = { cross: new Set<number>(), road: new Set<number>() }
  for (let seed = 1; seed < 40 && (seen.cross.size < 2 || seen.road.size < 2); seed++) {
    const route = new Route(seed, 'city-4')
    for (let i = 1; i < 30; i++) {
      route.focus(i * length)
      const s = route.at(i)
      if (s.type.id === 'crossing' && !s.van)
        for (const item of s.items.filter((a) => a.vehicle && a.traffic !== undefined)) {
          const tick = item.traffic! + 60 + 210 * 4
          // Each car of the cross road has its own key: the road's key plus its cycle (here the fourth).
          const a = frameAt(route, true, 'medium', item.z - 10, tick).find((c) => c.key === Math.round(item.z * 100) + 4)!
          const b = frameAt(route, true, 'medium', item.z - 10, tick + 6).find((c) => c.key === Math.round(item.z * 100) + 4)!
          const [fx, fz] = front(a.yaw)
          expect(fx * (b.x - a.x) + fz * (b.z - a.z)).toBeGreaterThan(0.1)
          // Straight along its own front, never sideways or rear first (also on crossings after a bend).
          expect(fx * (b.x - a.x) + fz * (b.z - a.z)).toBeGreaterThan(0.99 * Math.hypot(b.x - a.x, b.z - a.z))
          expect(b.travel).toBeGreaterThan(a.travel)
          seen.cross.add(item.dir ?? 1)
        }
      if (s.type.id === 'pavement' && s.turn === 0) {
        const z = i * length + 20
        const tick = 600
        for (const [r] of pavementRoad.entries())
          for (let k = 0; k < 3; k++) {
            const key = s.index * 6 + k * 2 + r
            const a = frameAt(route, true, 'medium', z, tick).find((c) => c.key === key)
            const b = frameAt(route, true, 'medium', z, tick + 6).find((c) => c.key === key)
            if (!a || !b || Math.abs(b.z - a.z) > 5) continue
            const [fx, fz] = front(a.yaw)
            expect(fx * (b.x - a.x) + fz * (b.z - a.z)).toBeGreaterThan(0.1)
            expect(b.travel).toBeGreaterThan(a.travel)
            seen.road.add(r)
          }
      }
    }
  }
  expect([...seen.cross].sort()).toEqual([-1, 1])
  expect([...seen.road].sort()).toEqual([0, 1])
})

it('every car type stands on its wheels at street height with near-round wheels', () => {
  const shape = sedan(true, 0xffffff, 1)
  const g = shape.build()
  const pos = g.getAttribute('position'),
    cell = g.getAttribute('cell')
  let tyre = Infinity
  for (let i = 0; i < pos.count; i++) if (cell.getX(i) === 3) tyre = Math.min(tyre, pos.getY(i))
  expect(tyre).toBeCloseTo(0, 5)
  for (const t of cars.all()) {
    const s = size(t, [g])
    expect(t.height).toBeGreaterThanOrEqual(1.35)
    expect(1.39 * s.y).toBeCloseTo(t.height)
    const k = stretch(s)
    expect(k).toBeLessThanOrEqual(wheelStretch)
    // Wheels drawn along the car at most 1.7 times taller than long (they were up to 1.92 before).
    expect(s.y / (s.z * k)).toBeLessThan(1.7)
  }
})

it('every car type has real proportions next to a 1.75 m person and keeps clear of kerbs, poles and lanes', () => {
  const g = sedan(true, 0xffffff, 1).build()
  const all = cars.all()
  for (const t of all) {
    const s = size(t, [g])
    expect(t.length).toBeGreaterThanOrEqual(3.6)
    expect(t.length).toBeLessThanOrEqual(4.4)
    expect(t.width).toBeGreaterThanOrEqual(1.6)
    expect(t.width).toBeLessThanOrEqual(1.8)
    expect(t.height).toBeGreaterThanOrEqual(1.4)
    expect(t.height).toBeLessThanOrEqual(1.65)
    // Near-uniform scale: never the half-length toy (length scale was 0.5 to 0.57 of the height scale).
    expect(s.z / s.y).toBeGreaterThanOrEqual(0.84)
    expect(s.x / s.y).toBeGreaterThanOrEqual(0.84)
  }
  const by = (k: 'length' | 'height') => [...all].sort((a, b) => a[k] - b[k]).map((t) => t.id)
  expect(by('height')[0]).toBe('sedan')
  expect(by('height').at(-1)).toBe('suv')
  expect(by('length')[0]).toBe('hatch')
  expect(blocker).toBe(cars.get('hatch'))
  const widest = Math.max(...all.map((t) => t.width)),
    longest = Math.max(...all.map((t) => t.length))
  // Kerb (street, turn): tyres (outer face 0.893 of the 1.79 m model body) off the kerb, body outside the outer lane.
  expect(kerbLane + (0.893 * widest) / 1.79).toBeLessThan(carriageway - 0.05)
  expect(kerbLane - widest / 2).toBeGreaterThan(1.5 * Math.max(segments.get('street').width, segments.get('turn').width))
  // Kerb slots 18 m apart, signs at x 6.0 in the free slots, lamps at 6.1: no car reaches them.
  expect(18 - longest).toBeGreaterThan(10)
  expect(kerbLane + (1.03 * widest) / 1.79).toBeLessThan(6.0)
  // Cross road 8 m wide: a car crossing it, mirrors included, stays off the corners.
  expect((1.03 * widest) / 1.79).toBeLessThan(crossHalf - 2)
  // Road beside the pavement: two lanes 4.6 m apart, both clear of the pavement kerb.
  expect(Math.abs(pavementRoad[0] - pavementRoad[1]) - widest).toBeGreaterThan(2)
  expect(pavementKerb - (pavementRoad[0] + widest / 2)).toBeGreaterThan(2)
})

it('kerb cars are seeded, drawn on medium and max only, nearest first and capped per tier', () => {
  const pick = (seed: number, photo: boolean, tier: string) => {
    const route = new Route(seed, 'city-4')
    let i = 1
    while (route.typeAt(i).id !== 'street') i++
    const z = i * length + 4
    route.focus(z)
    const all = [...kerbCars(route.at(i)), ...kerbCars(route.at(i + 1))]
    return { all, calls: frameAt(route, photo, tier, z, 100).filter((c) => c.key < 0), z }
  }
  for (const seed of [3, 11, 29]) {
    const a = pick(seed, true, 'medium'),
      b = pick(seed, true, 'medium')
    expect(a.calls.length).toBeGreaterThan(0)
    expect(b.calls).toEqual(a.calls)
    expect(a.calls.length).toBeLessThanOrEqual(kerbLimit.medium)
    const m = pick(seed, true, 'max')
    expect(m.calls.length).toBeGreaterThan(0)
    expect(m.calls.length).toBeLessThanOrEqual(kerbLimit.max)
    expect(pick(seed, false, 'lite').calls).toEqual([])
    // Nearest first: the drawn ones are the first kerb cars ahead.
    const ahead = a.all.filter((k) => k.d - a.z >= -6 && k.d - a.z <= 70).map((k) => k.key)
    expect(a.calls.map((c) => c.key)).toEqual(ahead.slice(0, a.calls.length))
    // Facing with the traffic of their side: right side away from the camera, left side towards it.
    for (const c of a.calls) {
      const k = a.all.find((x) => x.key === c.key)!
      expect(front(c.yaw)[1]).toBeCloseTo(k.x > 0 ? -1 : 1)
    }
  }
})

it('the fleet batch never exceeds its capacity and keeps its draw calls whatever the number of cars', () => {
  for (const tier of ['medium', 'max'] as const) {
    const b = batch(sedan(true, 0xffffff, tier === 'max' ? 2 : 1), tier, false, new T.Texture())
    const draws = b.group.children.length
    for (const n of [0, 3, 16, 40]) {
      b.begin()
      for (let i = 0; i < n; i++) b.put({ x: i, z: 0, yaw: 0 }, 0, 0, 0, cars.get('sedan'), 0xffffff)
      b.end()
      expect(b.group.children.length).toBe(draws)
      for (const m of b.group.children as T.InstancedMesh[]) expect(m.count).toBe(Math.min(n, b.capacity))
      expect(b.room()).toBe(b.capacity - Math.min(n, b.capacity))
    }
  }
  // Kerb cars fill only the room the blocking cars leave.
  const route = new Route(3, 'city-4')
  let i = 1
  while (route.typeAt(i).id !== 'street') i++
  const calls = frameAt(route, true, 'medium', i * length + 4, 100, 2)
  expect(calls.length).toBeLessThanOrEqual(2)
})

it('paints: every scheme gets a fair share and no type has more than one near-black scheme', () => {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const luminance = (hex: number) => 0.2126 * lin((hex >> 16) & 255) + 0.7152 * lin((hex >> 8) & 255) + 0.0722 * lin(hex & 255)
  for (const t of cars.all()) expect(t.paints.filter((p) => luminance(p) < 0.08).length).toBeLessThanOrEqual(1)
  const count = new Map<string, number>()
  let n = 0
  for (let seed = 1; seed <= 60; seed++)
    for (let key = -300; key < 300; key++) {
      const t = carType(seed, key)
      const id = t.id + scheme(seed, key, t)
      count.set(id, (count.get(id) ?? 0) + 1)
      n++
    }
  expect(count.size).toBe(16)
  for (const c of count.values()) expect(Math.abs(c / n - 1 / 16)).toBeLessThan(0.01)
  // Near-black cars (linear luminance under 0.08, about sRGB #4b4b4b) are at most 15 % of the cars drawn (were 6 schemes in 16).
  let dark = 0
  for (const [id, c] of count) if (luminance(Number(id.replace(/^\D+/, ''))) < 0.08) dark += c
  expect(dark / n).toBeLessThanOrEqual(0.15)
})
