import { expect, it } from 'vitest'
import { config as c, limit } from '../src/config'
import { CameraDirector } from '../src/camera'
import { Bus, type Action, type Role, type RunRecording } from '../src/types'
import { create, load, LocalRecordingStore, migrate, reader, scriptedRecordings, validate } from '../src/recordings'
import { actor, advance, caught, course, initial, step } from '../src/simulation'
import { content, home } from '../src/content'

function local() {
  const data = new Map<string, string>()
  return new LocalRecordingStore({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v)
    },
  })
}
function play(opponent: RunRecording) {
  const read = reader(opponent)
  const items = course(opponent.seed)
  let state = initial()
  const path = []
  while (!state.result) {
    const inputs = read(state.tick)
    const next = step(
      state,
      items,
      opponent.role === 'runner' ? { runner: inputs, chaser: [] } : { runner: [], chaser: inputs },
    )
    state = next.state
    path.push([state.runner.z, state.runner.lane, state.chaser.z, state.chaser.lane])
  }
  return { state, path }
}
it('has five scripted recordings, supports either role and repeats every tick', async () => {
  const store = local()
  expect(await store.list()).toHaveLength(5)
  for (const role of ['runner', 'chaser'] as Role[]) {
    const opponent = await store.pickOpponent(role, 1000)
    expect(opponent.role).not.toBe(role)
    expect(opponent.inputs.length).toBeGreaterThan(0)
    const run = play(opponent)
    expect(run).toEqual(play(JSON.parse(JSON.stringify(opponent))))
    expect(run.state.tick).toBeLessThanOrEqual(limit)
  }
  expect(course(4)).not.toEqual(course(5))
})
it('uses strict distance, either order, same lane, after both actions', () => {
  const a = actor(0),
    b = actor(c.catchDistance)
  expect(caught(a, b)).toBe(false)
  b.z -= 0.001
  expect(caught(b, a)).toBe(true)
  b.z = 1
  b.lane = 1
  expect(caught(a, b)).toBe(false)
  const state = { ...initial(), runner: a, chaser: b, tick: limit - 1 }
  expect(step(state, [], { runner: ['R'], chaser: [] }).state.result).toBe('chaser')
  expect(step(state, [], { runner: ['R'], chaser: ['L'] }).state.result).toBe('runner')
  expect(a.lane).toBe(0)
})
it('ends at exactly 3600 ticks when the runner is out of reach', () => {
  let state = initial()
  while (!state.result) state = step(state, [], { runner: state.tick ? [] : ['R'], chaser: [] }).state
  expect([state.tick, state.result]).toEqual([3600, 'runner'])
})
it('round trips a finished recording and selects it for the other role', async () => {
  const store = local()
  const opponent = await store.pickOpponent('runner', 1000)
  const r = create('runner', opponent)
  r.inputs = [
    [0, 'L'],
    [0, 'J'],
    [40, 'R'],
  ]
  const inputs = reader(r),
    other = reader(opponent),
    items = course(r.seed)
  let state = initial()
  while (!state.result) state = step(state, items, { runner: inputs(state.tick), chaser: other(state.tick) }).state
  r.durationTicks = state.tick
  r.result = state.result
  await store.save(r)
  const saved = await store.pickOpponent('chaser', 1000)
  expect(saved).toEqual(r)
  expect(saved).not.toBe(r)
  expect(reader(saved)(0)).toEqual(['L', 'J'])
  expect(create('chaser', saved).meta.depth).toBe(2)
  expect(load(saved).equipment).toHaveLength(5)
})
it('passes v1 through migrate and rejects unknown versions', () => {
  const r = create('runner')
  expect(migrate(r)).toBe(r)
  expect(() => migrate({ ...r, v: 2 as 1 })).toThrow()
})
it('clears only with the right action and delivers a special event', () => {
  const bus = new Bus(),
    camera = new CameraDirector(bus, 'runner', false)
  for (const [id, action] of [
    ['star', 'J'],
    ['gate', 'S'],
    ['box', 'J'],
  ] as const) {
    const items = [{ lane: 0, z: c.lead + 0.1, obstacle: content.obstacles.get(id) }]
    const next = step(initial(), items, { runner: [action], chaser: [] })
    next.events.forEach((send) => send(bus.emit.bind(bus)))
    expect(next.state.runner.hit > 0).toBe(id === 'box')
  }
  expect(camera.active).toBe(true)
})
const change = { tick: 1, metres: 0, coins: 0 }
const triggers = [
  (bus: Bus) => bus.emit('obstacleCleared', { role: 'runner', special: true }),
  (bus: Bus) => bus.emit('distanceChanged', { ...change, previous: 7, gap: 4 }),
  (bus: Bus) => bus.emit('distanceChanged', { ...change, previous: 2.11, gap: 2.1 }),
  (bus: Bus) => bus.emit('caught', undefined),
]
it.each(triggers.map((trigger, i) => ({ trigger, i })))(
  'orbit $i eases, cools down and respects settings',
  ({ trigger }) => {
    const bus = new Bus(),
      director = new CameraDirector(bus, 'runner', false)
    const reduced = new CameraDirector(bus, 'runner', true),
      chaser = new CameraDirector(bus, 'chaser', false)
    trigger(bus)
    expect(director.active).toBe(true)
    expect(reduced.active || chaser.active).toBe(false)
    director.update(0.5)
    expect(director.scale).toBe(0.25)
    expect(director.angle).toBeCloseTo(Math.PI)
    director.update(0.49)
    expect(director.angle).toBeCloseTo(2 * Math.PI)
    director.update(7)
    trigger(bus)
    expect(director.active).toBe(false)
    director.update(0.02)
    trigger(bus)
    expect(director.active).toBe(true)
  },
)

it('keeps earlier recordings eligible when two runners play before a chaser', async () => {
  const store = local()
  for (const seed of [3, 9]) await store.save(create('runner', undefined, seed))
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(3)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
})

it('resolves a different opponent city and cosmetic without changing local authorship', () => {
  const localAuthor = create('runner')
  const theme = load(localAuthor).theme
  content.themes.register({ ...theme, id: 'test-map', cityId: 'test-city', buildings: [0x445566] })
  content.cosmetics.register({ id: 'test-cap', slot: 'cap', tint: 0x112233 })
  const opponent = create('chaser')
  opponent.cityId = 'test-city'
  opponent.mapThemeId = 'test-map'
  opponent.cosmetics.cap = 'test-cap'
  expect(load(opponent).theme.id).toBe('test-map')
  expect(load(opponent).theme.buildings).not.toEqual(theme.buildings)
  expect(load(opponent).equipment.find(item => item.slot === 'cap')?.tint).toBe(0x112233)
  expect(create('runner', opponent).cityId).toBe(localAuthor.cityId)
})

it('replays a recording identically whichever city theme its run uses (F-06)', () => {
  const kyiv = content.themes.get('kyiv-day')
  const art = { sky: 0x8fd3ff, road: 0x7a6a5a, leaves: 0x5aa33f }
  content.themes.register({ ...kyiv, id: 'f06-map', cityId: 'f06-city', palette: art, buildings: [0xe8c39e] })
  const runner = create('runner', undefined, 21)
  const items = course(runner.seed)
  const a = actor(c.lead)
  // Answer every lane-0 obstacle with the action it needs, so the path depends on obstacle types.
  const ahead = items.filter((item) => item.lane === 0 && item.obstacle && item.obstacle.requires !== 'block')
  let k = 0
  for (let tick = 0; tick < limit; tick++) {
    while (ahead[k] && ahead[k].z < a.z) k++
    const actions: Action[] = []
    if (ahead[k] && ahead[k].z - a.z < 3 && !a.move) actions.push(ahead[k++].obstacle!.requires as Action)
    for (const action of actions) runner.inputs.push([tick, action])
    advance(a, 'runner', actions, items, () => {})
  }
  const elsewhere: RunRecording = { ...runner, cityId: 'f06-city', mapThemeId: 'f06-map' }
  const end = (r: RunRecording) => {
    const read = reader(r),
      track = course(r.seed)
    let state = initial()
    while (!state.result) state = step(state, track, { runner: read(state.tick), chaser: [] }).state
    return state
  }
  expect(load(elsewhere).theme.palette).toEqual(art)
  expect(end(elsewhere)).toEqual(end(runner))
  expect(end(runner).runner.z).toBeCloseTo(a.z)
})

it('adds a home city from its definition and content.ts only (F-03b)', () => {
  const kyiv = content.themes.get('kyiv-day')
  expect(kyiv.name).toEqual({ uk: 'Київ', en: 'Kyiv' })
  content.themes.register({ ...kyiv, id: 'f03-map', cityId: 'f03-city', name: { uk: 'Львів', en: 'Lviv' } })
  const previous = home.theme
  home.theme = 'f03-map'
  try {
    const r = create('runner')
    expect([r.cityId, r.mapThemeId]).toEqual(['f03-city', 'f03-map'])
    expect(load(r).theme.name.en).toBe('Lviv')
  } finally {
    home.theme = previous
  }
  expect(Object.keys(c)).not.toContain('authorTheme')
})

it('exports scripted recordings and a validator for other stores (F-03c)', async () => {
  const bots = scriptedRecordings()
  expect(bots).toEqual(await local().list())
  expect(bots.map((r) => r.role).sort()).toEqual(['chaser', 'chaser', 'chaser', 'runner', 'runner'])
  const r = create('runner')
  expect(validate(JSON.parse(JSON.stringify(r)))).toEqual(r)
  for (const bad of [null, { v: 1 }, { ...r, inputs: [[0, 'X']] }, { ...r, role: 'tagger' }, { ...r, v: 2 }])
    expect(() => validate(bad)).toThrow()
})
it('skips unreadable stored records instead of blocking every run (F-09)', async () => {
  const future = { ...create('runner', undefined, 7), v: 2 }
  const data = new Map([['tag-chain.v1', JSON.stringify([future])]])
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  expect((await store.pickOpponent('chaser', 1000)).meta.depth).toBe(0)
  await store.save(create('runner', undefined, 9))
  expect(JSON.parse(data.get('tag-chain.v1')!)).toHaveLength(2)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
  data.set('tag-chain.v1', '{bad')
  expect((await store.pickOpponent('runner', 1000)).meta.depth).toBe(0)
})

it('catches when a setback moves the runner past the chaser in the same lane (F-07)', () => {
  const box = content.obstacles.get('box')
  const items = [{ z: 10.1, lane: 0, obstacle: box }]
  const state = { ...initial(), runner: actor(10), chaser: { ...actor(8.5), next: 1 } }
  const next = step(state, items, { runner: [], chaser: [] }).state
  expect(next.runner.z).toBeLessThan(next.chaser.z - c.catchDistance)
  expect(next.result).toBe('chaser')
  const apart = { ...state, chaser: { ...state.chaser, lane: 1 } }
  expect(step(apart, items, { runner: [], chaser: [] }).state.result).toBe(null)
})

it('lets a clean chaser catch a clean runner before the timer, but not one that is set back (F-08)', () => {
  const closing = c.speed.chaser - c.speed.runner
  expect((c.lead - c.catchDistance) / closing).toBeLessThan(c.seconds)
  let state = initial()
  while (!state.result) state = step(state, [], { runner: [], chaser: [] }).state
  expect(state.result).toBe('chaser')
  expect(state.tick).toBeGreaterThan(limit * 0.75)
  state = { ...initial(), chaser: actor(-c.penalty) }
  while (!state.result) state = step(state, [], { runner: [], chaser: [] }).state
  expect([state.result, state.tick]).toEqual(['runner', limit])
})
