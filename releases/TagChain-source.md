## File tree

```text
game/src/config.ts
game/src/types.ts
game/src/simulation.ts
game/src/registry.ts
game/src/content.ts
game/src/recordings.ts
game/src/models.ts
game/src/street.ts
game/src/render.ts
game/src/camera.ts
game/src/input.ts
game/src/strings.ts
game/src/ui.ts
game/src/main.ts
game/src/style.css
game/tests/game.test.ts
game/package.json
game/tsconfig.json
game/vite.config.ts
game/index.html
game/README.md
```

### game/src/config.ts

```ts
/** Simulation values are part of the v1 recording contract. Distances in metres. */
export const config = {
  hz: 60,
  authorTheme: 'kyiv-day',
  seconds: 60,
  lead: 8,
  lane: 2.4,
  speed: { runner: 11, chaser: 11.1 },
  catchDistance: 1.15,
  penalty: 3,
  moveTicks: 45,
  row: 17,
  firstRow: 32,
  hitTicks: 18,
  coinsPerRow: 4,
  coinSpacing: 2,
  botLead: 6,
  botSkip: 4,
  frameLimit: 0.1,
  camera: { cooldown: 8, duration: 1, slow: 0.25, sharp: 1.5, close: 2.1 },
  rating: 1000,
  swipe: 22,
  maxPixelRatio: 1.6,
} as const
/** Fixed run limit. */
export const limit = config.hz * config.seconds
```

### game/src/types.ts

```ts
/** A recording always keeps its author's role. */
export type Role = 'runner' | 'chaser'
/** Zero-based tick actions, in arrival order. */
export type Action = 'L' | 'R' | 'J' | 'S'
/** Equipment and behaviour choices. */
export type Slot = 'cap' | 'outfit' | 'shoes' | 'reaction' | 'dance'
/** Portable input-only format. Result names the winning role. */
export interface RunRecording {
  v: 1
  seed: number
  role: Role
  cityId: string
  mapThemeId: string
  cosmetics: Record<Slot, string>
  durationTicks: number
  inputs: [number, Action][]
  result: Role
  meta: { rating: number; depth: number }
}
/** Simulation notifications. */
export interface Events {
  obstacleCleared: { role: Role; special: boolean }
  distanceChanged: { gap: number; previous: number; metres: number; coins: number; tick: number }
  caught: undefined
  runEnded: Role
}
/** Per-run synchronous dispatcher. Release with the run. */
export class Bus {
  private listeners: { [K in keyof Events]: Set<(event: Events[K]) => void> } = {
    obstacleCleared: new Set(),
    distanceChanged: new Set(),
    caught: new Set(),
    runEnded: new Set(),
  }
  on<K extends keyof Events>(name: K, callback: (event: Events[K]) => void) {
    const set = this.listeners[name]
    set.add(callback)
    return () => set.delete(callback)
  }
  emit<K extends keyof Events>(name: K, event: Events[K]) {
    this.listeners[name]?.forEach((fn) => fn(event))
  }
}
```

### game/src/simulation.ts

```ts
import { config as c, limit } from './config'
import { content } from './content'
import type { MapTheme, Obstacle } from './registry'
import type { Action, Events, Role } from './types'
/** An absent obstacle denotes a coin. */
export interface Item {
  z: number
  lane: number
  obstacle?: Obstacle
}
/** Generate once for both roles. */
export function course(seed: number, theme: MapTheme) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const weights = Object.entries(theme.weights)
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
  if (caught(runner, chaser)) {
    result = 'chaser'
    emit('caught', undefined)
  } else if (tick >= limit) result = 'runner'
  if (result) emit('runEnded', result)
  return { state: { runner, chaser, tick, result }, events, previous }
}
```

### game/src/registry.ts

```ts
import type { Role, Slot } from './types'
/** Stable identifiers are persisted. */
export class Registry<T extends { id: string }> {
  private entries = new Map<string, T>()
  register(def: T) {
    if (this.entries.has(def.id)) throw Error(def.id)
    this.entries.set(def.id, def)
  }
  get(id: string) {
    const def = this.entries.get(id)
    if (!def) throw Error(id)
    return def
  }
}
/** An omitted tint keeps the role's colours. */
export interface Cosmetic {
  id: string
  slot: Slot
  tint?: number
  animation?: 'flee-react' | 'win-dance'
}
/** A weighted course and its street art direction. */
export interface MapTheme {
  id: string
  cityId: string
  palette: { sky: number; road: number; leaves: number }
  buildings: number[]
  props: ('flags' | 'trees' | 'lights')[]
  weights: Record<string, number>
}
/** A block can only be avoided by changing lanes. */
export interface Obstacle {
  id: string
  requires: 'J' | 'S' | 'block'
  special: boolean
  color: number
}
/** Primitive character design. */
export interface Character {
  id: Role
  jacket: number
  pants: number
  hat: number
  pixel: boolean
}
```

### game/src/content.ts

```ts
import { Registry, type Character, type Cosmetic, type MapTheme, type Obstacle } from './registry'
import type { Slot } from './types'
/** Single registration point for content packs. */
export const content = {
  characters: new Registry<Character>(),
  cosmetics: new Registry<Cosmetic>(),
  themes: new Registry<MapTheme>(),
  obstacles: new Registry<Obstacle>(),
}
/** Default loadout for new authors. */
export const defaults: Record<Slot, string> = {
  cap: 'standard',
  outfit: 'street',
  shoes: 'trainers',
  reaction: 'steady',
  dance: 'stride',
}
for (const slot of Object.keys(defaults) as Slot[]) content.cosmetics.register({ slot, id: defaults[slot] })
content.characters.register({ id: 'runner', jacket: 0x1558ee, pants: 0x20244c, hat: 0xff338c, pixel: false })
content.characters.register({ id: 'chaser', jacket: 0x778451, pants: 0x465138, hat: 0x58683f, pixel: true })
content.obstacles.register({ id: 'rail', requires: 'J', special: false, color: 0xff5729 })
content.obstacles.register({ id: 'star', requires: 'J', special: true, color: 0xec32bc })
content.obstacles.register({ id: 'gate', requires: 'S', special: false, color: 0x2362ee })
content.obstacles.register({ id: 'box', requires: 'block', special: false, color: 0xdf472a })
content.themes.register({
  id: 'kyiv-day',
  cityId: 'kyiv',
  palette: { sky: 0x65ccff, road: 0x657298, leaves: 0x69bb47 },
  buildings: [0xffcd85, 0xf29778, 0x77cabc, 0xffdb9c, 0x93afd9],
  props: ['trees', 'flags', 'lights'],
  weights: { rail: 3, gate: 3, box: 3, star: 2 },
})
```

### game/src/recordings.ts

```ts
import { config as c, limit } from './config'
import { content, defaults } from './content'
import { advance, actor, course } from './simulation'
import type { Action, Role, RunRecording, Slot } from './types'
/** Add a version branch converting older fields before returning the current shape. */
export function migrate(recording: RunRecording): RunRecording {
  if (recording.v === 1) return recording
  throw Error(String(recording.v))
}
/** Resolve the author's city and equipment before starting the clock. */
export function load(recording: RunRecording) {
  const theme = content.themes.get(recording.mapThemeId)
  if (theme.cityId !== recording.cityId) throw Error(recording.cityId)
  const equipment = (Object.keys(defaults) as Slot[]).map((slot) => {
    const item = content.cosmetics.get(recording.cosmetics[slot])
    if (item.slot !== slot) throw Error(item.id)
    return item
  })
  return { theme, equipment, character: content.characters.get(recording.role) }
}
/** Start the next link on the same deterministic course. */
export function create(role: Role, opponent?: RunRecording, seed = 1): RunRecording {
  return {
    v: 1,
    role,
    seed: opponent?.seed ?? seed,
    cityId: content.themes.get(c.authorTheme).cityId,
    mapThemeId: c.authorTheme,
    cosmetics: { ...defaults },
    durationTicks: 0,
    inputs: [],
    result: 'runner',
    meta: { rating: c.rating, depth: (opponent?.meta.depth ?? -1) + 1 },
  }
}
/** Consume inputs monotonically, including multiple actions on one tick. */
export function reader(recording: RunRecording) {
  let index = 0
  return (tick: number) => {
    const actions: Action[] = []
    while (recording.inputs[index]?.[0] === tick) actions.push(recording.inputs[index++][1])
    return actions
  }
}
function scripted(role: Role, seed: number) {
  const r = create(role, undefined, seed)
  r.durationTicks = limit
  const items = course(seed, load(r).theme)
  const a = actor(role === 'runner' ? c.lead : 0)
  const rows = items.filter((item, i) => !item.obstacle && items[i - 1]?.obstacle)
  let row = 0
  for (let tick = 0; tick < limit; tick++) {
    const actions: Action[] = []
    const next = rows[row]
    if (next && next.z - a.z < c.botLead) {
      if ((row + seed) % c.botSkip !== 0) {
        const delta = next.lane - a.lane
        for (let i = 0; i < Math.abs(delta); i++) actions.push(delta > 0 ? 'R' : 'L')
      }
      row++
    }
    for (const action of actions) r.inputs.push([tick, action])
    advance(a, role, actions, items, () => {})
  }
  return r
}
/** Asynchronous boundary shared by local and remote stores. */
export interface RecordingStore {
  save(recording: RunRecording): Promise<void>
  pickOpponent(role: Role, rating: number): Promise<RunRecording>
  list(): Promise<RunRecording[]>
}
/** Prefer unused recordings, then the nearest rating and newest link. */
export class LocalRecordingStore implements RecordingStore {
  private key = 'tag-chain.v1'
  private turns = { runner: 0, chaser: 0 }
  private bots = [13, 27, 42, 56, 89].map((seed, i) => scripted(i % 2 ? 'runner' : 'chaser', seed))
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'>) {}
  private saved(): RunRecording[] {
    const data: RunRecording[] = JSON.parse(this.storage.getItem(this.key) ?? '[]')
    return data.map(migrate)
  }
  async list() {
    return [...this.saved(), ...this.bots]
  }
  async save(recording: RunRecording) {
    this.storage.setItem(this.key, JSON.stringify([...this.saved(), recording]))
  }
  async pickOpponent(role: Role, rating: number) {
    // Appending keeps indices stable across sessions, including equal recordings.
    const usedKey = this.key + '.used'
    const used = new Set<number>(JSON.parse(this.storage.getItem(usedKey) ?? '[]'))
    const players = this.saved()
      .map((r, index) => ({ r, index }))
      .filter(({ r }) => r.role !== role)
    const best = players.sort(
      (a, b) =>
        Number(used.has(a.index)) - Number(used.has(b.index)) ||
        Math.abs(a.r.meta.rating - rating) - Math.abs(b.r.meta.rating - rating) ||
        b.index - a.index,
    )[0]
    if (best) {
      used.add(best.index)
      this.storage.setItem(usedKey, JSON.stringify([...used]))
      return best.r
    }
    const choices = this.bots.filter((r) => r.role !== role)
    return choices[this.turns[role]++ % choices.length]
  }
}
```

### game/src/models.ts

```ts
import * as T from 'three'
import { config } from './config'
import type { load } from './recordings'
import type { Actor } from './simulation'
/** Batch rigid parts into one draw call per moving group. */
export class Blocks {
  private parts: { matrix: T.Matrix4; color: T.Color }[] = []
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: number, roll = 0) {
    const part = new T.Object3D()
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.z = roll
    part.updateMatrix()
    this.parts.push({ matrix: part.matrix, color: new T.Color(color) })
  }
  build(parent: T.Object3D) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), this.parts.length)
    this.parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    parent.add(mesh)
    return mesh
  }
}
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}
type Pose = 'run' | 'jump' | 'slide' | 'flee-react' | 'win-dance'
/** Local -Z is forward. Each foot pivots independently at the hip. */
export function character(parent: T.Scene, design: ReturnType<typeof load>) {
  const { character: def, equipment } = design
  const root = group(parent),
    body = group(root)
  const slots = {
    head: group(body, 0, 1.48),
    torso: group(body),
    feet: [group(body, -0.17, 0.77), group(body, 0.17, 0.77)],
    fx: group(body),
  }
  const arms = [group(body, -0.42, 1.32), group(body, 0.42, 1.32)]
  const tint = (slot: string, base: number) => equipment.find((i) => i.slot === slot)?.tint ?? base
  const jacket = tint('outfit', def.jacket),
    hat = tint('cap', def.hat)
  const skin = 0xffb477,
    dark = 0x291e32,
    white = 0xfff8ea
  const head = new Blocks(),
    torso = new Blocks()
  head.add(0, 0.27, 0, 0.59, 0.56, 0.52, skin)
  head.add(0, 0.37, 0.2, 0.61, 0.36, 0.19, dark)
  head.add(0, 0.6, 0, 0.7, 0.22, 0.66, hat)
  head.add(0, 0.73, 0, 0.53, 0.08, 0.51, hat)
  head.add(0, 0.51, -0.39, 0.69, 0.07, 0.29, hat)
  head.add(0, 0.63, -0.34, 0.14, 0.08, 0.02, white)
  head.add(0, 0.19, -0.29, 0.1, 0.09, 0.09, 0xef8753)
  head.add(0, 0.09, -0.27, 0.14, 0.027, 0.02, dark)
  torso.add(0, 1.1, 0, 0.66, 0.74, 0.45, jacket)
  torso.add(0, 0.78, 0, 0.68, 0.12, 0.48, def.pixel ? 0x303524 : 0x123ea2)
  if (!def.pixel) {
    torso.add(0, 1.43, 0.14, 0.74, 0.25, 0.48, jacket)
    torso.add(0, 1.3, 0.28, 0.52, 0.2, 0.18, 0x1844bd)
    torso.add(0, 0.96, -0.24, 0.47, 0.19, 0.05, 0x123ea2)
  } else {
    torso.add(0, 1.18, -0.245, 0.32, 0.49, 0.07, 0x424e34)
    torso.add(0, 0.78, -0.26, 0.14, 0.09, 0.05, 0xc3ac6a)
  }
  function pixels(b: Blocks, x: number, y: number, z: number, n: number) {
    if (!def.pixel) return
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1])
        b.add(
          x + (((i * 7) % 5) - 2) * 0.066,
          y + (((i * 11) % 7) - 3) * 0.075,
          side * z,
          0.103,
          0.08,
          0.014,
          [0x414832, 0xa6a16c, 0x59613d, 0xc0b984][i % 4],
        )
  }
  pixels(torso, -0.115, 1.12, 0.23, 13)
  pixels(torso, 0.115, 1.17, 0.23, 11)
  for (const [i, s] of [-1, 1].entries()) {
    head.add(s * 0.13, 0.28, -0.269, 0.066, 0.094, 0.03, dark)
    head.add(s * 0.13, 0.38, -0.27, 0.14, 0.036, 0.03, dark, s * 0.12)
    head.add(s * 0.3, 0.21, 0, 0.09, 0.14, 0.12, skin)
    head.add(s * 0.26, 0.4, 0.01, 0.1, 0.19, 0.45, dark)
    if (!def.pixel) torso.add(s * 0.11, 1.28, -0.24, 0.028, 0.29, 0.03, white)
    const arm = new Blocks(),
      leg = new Blocks()
    arm.add(0, -0.17, 0, 0.23, 0.49, 0.29, jacket)
    arm.add(0, -0.39, -0.115, 0.22, 0.22, 0.32, jacket)
    arm.add(0, -0.4, -0.31, 0.2, 0.19, 0.17, skin)
    if (def.pixel) {
      arm.add(s * 0.12, -0.1, 0, 0.02, 0.07, 0.17, 0x1374ea)
      arm.add(s * 0.12, -0.17, 0, 0.02, 0.07, 0.17, 0xffd632)
    }
    arm.build(arms[i])
    leg.add(0, -0.31, 0, 0.28, 0.61, 0.33, def.pants)
    pixels(leg, 0, -0.3, 0.17, 8)
    leg.add(0, -0.64, -0.05, 0.31, 0.2, 0.46, tint('shoes', def.pixel ? dark : white))
    leg.add(0, -0.73, -0.05, 0.32, 0.07, 0.48, def.pixel ? 0x151525 : hat)
    leg.build(slots.feet[i])
  }
  head.build(slots.head)
  torso.build(slots.torso)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.56, 12),
    new T.MeshBasicMaterial({ color: 0x142141, transparent: true, opacity: 0.32 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.018
  root.add(shadow)
  function animate(pose: Pose, phase: number, t: number) {
    const jump = pose === 'jump',
      slide = pose === 'slide'
    const swing = jump ? 0.85 : slide ? 1.32 : 0.78 * Math.sin(phase)
    body.position.y = jump ? 1.65 * Math.sin(Math.PI * t) : slide ? 0.03 : 0.105 * Math.abs(Math.sin(phase))
    body.scale.y = slide ? 0.39 : 1
    slots.torso.rotation.x = slide ? -0.25 : 0
    slots.head.rotation.y = 0.07 * Math.sin(phase)
    slots.feet.forEach((foot, i) => {
      foot.rotation.x = slide ? 1.3 : swing * (i ? -1 : 1)
      arms[i].rotation.x = -foot.rotation.x * (jump ? 1.6 : 1)
    })
  }
  function update(a: Actor, phase: number, blend: number, result?: string | null) {
    root.position.x += (a.lane * config.lane - root.position.x) * blend
    root.position.z = -a.z
    body.rotation.z = a.hit ? 0.16 * Math.sin(a.hit) : 0
    const slot = result === def.id ? 'dance' : 'reaction'
    const fallback =
      equipment.find((i) => i.slot === slot)?.animation ?? (slot === 'dance' ? 'win-dance' : 'flee-react')
    animate(
      result ? fallback : a.move === 'J' ? 'jump' : a.move === 'S' ? 'slide' : 'run',
      phase,
      1 - a.remaining / config.moveTicks,
    )
  }
  return { root, slots, animate, update }
}
```

### game/src/street.ts

```ts
import * as T from 'three'
import { Blocks } from './models'
import { config } from './config'
import type { MapTheme, Obstacle } from './registry'
import type { Item } from './simulation'
const white = 0xfff7df,
  ink = 0x344263
function district(theme: MapTheme) {
  const b = new Blocks()
  b.add(0, -0.12, 0, 16, 0.22, 120, theme.palette.road)
  for (let i = 0; i < 30; i++)
    for (const side of [-1, 1]) {
      b.add(side * 1.2, 0.001, i * 4 - 59, 0.09, 0.01, 1.95, white)
      b.add(side * 3.64, 0.01, i * 4 - 58, 0.1, 0.02, 4, 0xffd654)
      b.add(side * 4, 0.09, i * 4 - 58, 0.33, 0.2, 4, white)
    }
  for (const s of [-1, 1]) {
    b.add(s * 6, 0.05, 0, 4, 0.2, 120, 0xd3c6b7)
    for (let i = 0; i < 12; i++) {
      const z = 10 * i - 55,
        h = 8 + ((i * 3 + s + 3) % 5) * 1.6
      const color = theme.buildings[(i + 2 + s) % theme.buildings.length]
      b.add(s * 11, h / 2, z, 7, h, 9.95, color)
      b.add(s * 11, h, z, 7.6, 0.38, 10, white)
      b.add(s * 11, h + 0.45, z, 7, 0.6, 9.8, ink)
      b.add(s * 7.42, 3, z, 0.32, 0.23, 10, white)
      b.add(s * 7.2, 2.7, z, 1.15, 0.22, 6, i % 2 ? 0xf4644e : 0x168d92)
      for (let y = 1.4; y < h - 1; y += 2.6)
        for (let j = -1; j < 2; j++) {
          b.add(s * 7.46, y, z + 3 * j, 0.18, 1.94, 1.72, white)
          b.add(s * 7.36, y, z + 3 * j, 0.09, 1.6, 1.42, 0x476487)
          b.add(s * 7.29, y + 0.24, z + 3 * j, 0.06, 0.08, 1.44, white)
          b.add(s * 7.29, y, z + 3 * j, 0.05, 1.6, 0.07, white)
        }
      if (theme.props.includes('trees')) {
        b.add(s * 5.4, 1.38, z, 0.35, 2.6, 0.35, 0x8c4c32)
        b.add(s * 5.4, 3, z, 2.2, 2.1, 2.1, theme.palette.leaves)
        b.add(s * 5.45, 4.24, z, 1.62, 1, 1.63, 0x99d947)
        b.add(s * 5.25, 0.48, z + 1, 1.2, 0.68, 2, 0x479455)
      }
      if (theme.props.includes('lights')) {
        b.add(s * 4.58, 2.8, z + 4, 0.115, 5.6, 0.115, ink)
        b.add(s * 3.93, 5.55, z + 4, 1.45, 0.12, 0.14, ink)
        b.add(s * 3.33, 5.44, z + 4, 0.65, 0.14, 0.3, white)
        if (s === 1 && i % 2 === 0) b.add(0, 5.8, z + 4, 9.2, 0.035, 0.035, ink)
      }
      if (theme.props.includes('flags') && i % 2 === 1) {
        b.add(s * 5.6, 4.75, z + 4, 2, 0.61, 0.055, 0x1073eb)
        b.add(s * 5.6, 4.14, z + 4, 2, 0.61, 0.055, 0xffd524)
      }
    }
  }
  return b
}
function barrier(o: Obstacle) {
  const b = new Blocks(),
    gate = o.requires === 'S',
    block = o.requires === 'block'
  const y = gate ? 1.62 : block ? 1.14 : 0.48
  b.add(0, y, 0, 2, block ? 2.28 : 0.76, 0.44, o.color)
  for (const s of [-1, 1]) {
    b.add(s * 0.9, y / 2, 0, 0.13, y, 0.3, ink)
    b.add(
      block ? 0 : s * 0.32,
      y,
      0.24,
      0.13,
      block ? 1.24 : 0.56,
      0.04,
      white,
      block ? s * 0.56 : s * (gate ? -0.85 : 0.85),
    )
    b.add(s * 0.89, y, 0.24, 0.1, 0.59, 0.04, white)
  }
  return b
}
/** Reuse the same street along the route. Share obstacle geometry by definition. */
export function street(scene: T.Scene, theme: MapTheme, items: Item[]) {
  const chunk = district(theme).build(scene)
  const second = chunk.clone()
  scene.add(second)
  const prototypes = new Map<string, T.InstancedMesh>()
  const gold = new T.Mesh(
    new T.CylinderGeometry(0.33, 0.33, 0.1, 12),
    new T.MeshBasicMaterial({ color: 0xffce14 }),
  )
  gold.rotation.x = Math.PI / 2
  const centre = new T.Mesh(
    new T.CylinderGeometry(0.235, 0.235, 0.12, 12),
    new T.MeshBasicMaterial({ color: 0xff9a00 }),
  )
  gold.add(centre)
  const shine = new T.Mesh(new T.BoxGeometry(0.07, 0.14, 0.29), new T.MeshBasicMaterial({ color: white }))
  gold.add(shine)
  const objects = items.map(({ lane, z, obstacle }) => {
    let mesh: T.Object3D
    if (obstacle) {
      const base = prototypes.get(obstacle.id)
      mesh = base ? base.clone() : barrier(obstacle).build(scene)
      if (!base) prototypes.set(obstacle.id, mesh as T.InstancedMesh)
    } else mesh = gold.clone()
    scene.add(mesh)
    mesh.position.set(lane * config.lane, obstacle ? 0 : 0.92, -z)
    return mesh
  })
  return (z: number, next: number, time: number) => {
    chunk.position.z = -120 * Math.round(z / 120)
    second.position.z = chunk.position.z + (z + chunk.position.z > 0 ? -120 : 120)
    objects.forEach((mesh, i) => {
      const dz = items[i].z - z
      mesh.visible = i >= next && dz < 65 && dz > -2
      if (mesh.visible && !items[i].obstacle) mesh.rotation.z = time * 3
    })
  }
}
```

### game/src/render.ts

```ts
import * as T from 'three'
import { character } from './models'
import { street } from './street'
import { config } from './config'
import type { load } from './recordings'
import type { initial, Item } from './simulation'
import type { Role } from './types'
type Design = ReturnType<typeof load>
/** A single scene owner for the title screen or a run. */
export function render(designs: Record<Role, Design>, items: Item[], theme = designs.runner.theme) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  const canvas = renderer.domElement
  document.body.prepend(canvas)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.05, 110)
  scene.fog = new T.Fog(0xfff4db, 13, 62)
  scene.add(new T.HemisphereLight(0xfffaff, 0xffe6dc, 1.98))
  const sun = new T.DirectionalLight(0xfff3d9, 2.1)
  sun.position.set(-5, 9, 5)
  scene.add(sun)
  document.body.style.setProperty('--sky', '#' + theme.palette.sky.toString(16).padStart(6, '0'))
  const drawStreet = street(scene, theme, items)
  const models = { runner: character(scene, designs.runner), chaser: character(scene, designs.chaser) }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, config.maxPixelRatio))
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  function title(time: number) {
    drawStreet(0, 0, time)
    for (const role of ['runner', 'chaser'] as const) {
      const s = role === 'runner' ? -1 : 1
      const model = models[role]
      model.root.position.set(0.82 * s, 0, 0)
      model.root.rotation.y = Math.PI + s * 0.34
      model.animate('run', time * 3 + s * 1.35, 0)
    }
    camera.position.set(0, 1.27, Math.max(4.65, 2.85 / camera.aspect))
    camera.lookAt(0, 1.18, 0)
    renderer.render(scene, camera)
  }
  function frame(state: ReturnType<typeof initial>, role: Role, angle: number, dt: number) {
    const player = state[role]
    drawStreet(player.z, player.next, state.tick / config.hz)
    for (const r of ['runner', 'chaser'] as const) {
      models[r].update(state[r], state.tick * 0.23, 1 - Math.exp(-22 * dt), state.result)
    }
    const x = models[role].root.position.x
    const other = role === 'runner' ? 'chaser' : 'runner'
    const behind = player.z - state[other].z
    models[other].root.visible = angle !== 0 || behind < 0.25 || state[other].lane !== player.lane
    const arc = Math.sin(angle / 2)
    const radius = 5.7 - 2.2 * arc
    camera.position.set(x * 0.74 + Math.sin(angle) * radius, 3.05 + arc, -player.z + Math.cos(angle) * radius)
    camera.lookAt(x * 0.78, 1.03, -player.z - 3.7 * (1 - arc))
    renderer.render(scene, camera)
  }
  function dispose() {
    window.removeEventListener('resize', resize)
    const resources = new Set<T.BufferGeometry | T.Material>()
    scene.traverse((node) => {
      if (node instanceof T.InstancedMesh) node.dispose()
      if (node instanceof T.Mesh) {
        resources.add(node.geometry)
        for (const m of Array.isArray(node.material) ? node.material : [node.material]) resources.add(m)
      }
    })
    resources.forEach((r) => r.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return { canvas, title, frame, dispose }
}
```

### game/src/camera.ts

```ts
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
```

### game/src/input.ts

```ts
import { config } from './config'
import type { Action } from './types'
/** Bind only while playing. */
export function controls(canvas: HTMLCanvasElement, send: (action: Action) => void) {
  const keys: Record<string, Action> = {
    ArrowLeft: 'L',
    ArrowRight: 'R',
    ArrowUp: 'J',
    ArrowDown: 'S',
    KeyA: 'L',
    KeyD: 'R',
    KeyW: 'J',
    KeyS: 'S',
    Space: 'J',
  }
  const controller = new AbortController()
  const options = { signal: controller.signal }
  window.addEventListener(
    'keydown',
    (e) => {
      if (keys[e.code]) {
        e.preventDefault()
        if (!e.repeat) send(keys[e.code])
      }
    },
    options,
  )
  let x = 0,
    y = 0,
    id = -1
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      x = e.clientX
      y = e.clientY
      id = e.pointerId
      canvas.setPointerCapture(id)
    },
    options,
  )
  function swipe(e: PointerEvent) {
    if (e.pointerId !== id) return
    const dx = e.clientX - x,
      dy = e.clientY - y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < config.swipe) return
    send(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'S' : 'J')
    id = -1
  }
  canvas.addEventListener('pointermove', swipe, options)
  canvas.addEventListener('pointerup', swipe, options)
  return () => controller.abort()
}
```

### game/src/strings.ts

```ts
/** All player-facing copy. */
export const strings = {
  uk: {
    first: 'TAG',
    second: 'CHAIN',
    name: 'Доганялки / У квача',
    city: 'Київ',
    language: 'EN',
    runner: 'Тікати',
    chaser: 'Доганяти',
    runnerRole: 'Утікач',
    chaserRole: 'Квач',
    reduce: 'Менше руху камери',
    help: '← →  Смуга     ↑  Стрибок     ↓  Підкат',
    touch: 'Свайп убік • Вгору — стрибок • Вниз — підкат',
    danger: 'Небезпека',
    close: 'До цілі',
    win: 'Перемога!',
    loss: 'Поразка',
    tagged: 'Квач наздогнав утікача',
    escaped: 'Утікач протримався до фінішу',
    retry: 'Ще раз',
    menu: 'Змінити роль',
    coins: 'Монети',
    m: 'м',
    s: 'с',
    chain: 'Ланка',
    error: 'Запис недоступний',
    saving: 'Збереження…',
    saved: 'Запис збережено',
  },
  en: {
    first: 'TAG',
    second: 'CHAIN',
    name: 'Street tag',
    city: 'Kyiv',
    language: 'УКР',
    runner: 'Run away',
    chaser: 'Chase',
    runnerRole: 'Runner',
    chaserRole: 'Chaser',
    reduce: 'Reduce camera motion',
    help: '← →  Lane     ↑  Jump     ↓  Slide',
    touch: 'Swipe sideways • Up to jump • Down to slide',
    danger: 'Danger',
    close: 'Target',
    win: 'You win!',
    loss: 'You lost',
    tagged: 'The chaser caught the runner',
    escaped: 'The runner escaped',
    retry: 'Retry',
    menu: 'Change role',
    coins: 'Coins',
    m: 'm',
    s: 's',
    chain: 'Link',
    error: 'Recording unavailable',
    saving: 'Saving…',
    saved: 'Recording saved',
  },
}
```

### game/src/ui.ts

```ts
import { strings } from './strings'
import { config as c, limit } from './config'
import type { Bus, Role } from './types'
const main = document.querySelector('main')!
let lang: keyof typeof strings = navigator.language.startsWith('uk') ? 'uk' : 'en'
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
/** Read motion preference at run start. */
export function reduceMotion() {
  return reduced
}
function button(selector: string, fn: () => void) {
  main.querySelector<HTMLButtonElement>(selector)!.onclick = fn
}
function help() {
  const s = strings[lang]
  return matchMedia('(pointer:coarse)').matches ? s.touch : s.help
}
/** Role selection. */
export function menu(start: (role: Role) => void, error = false) {
  const s = strings[lang]
  document.documentElement.lang = lang
  document.title = s.first + ' ' + s.second + ' • ' + s.name
  main.innerHTML = `
    <header><b><i></i>${s.city}</b><button id="lang">${s.language}</button></header>
    <section><h1>${s.first} <em>${s.second}</em></h1>
    <strong>${error ? s.error : s.name}</strong></section>
    <footer><div class="buttons"><button id="runner">${s.runner}</button>
    <button id="chaser">${s.chaser}</button></div>
    <p>${help()}</p><label><input type="checkbox" ${reduced ? 'checked' : ''}>${s.reduce}</label></footer>`
  button('#lang', () => {
    lang = lang === 'uk' ? 'en' : 'uk'
    menu(start, error)
  })
  main.querySelector('input')!.onchange = (e) => {
    reduced = (e.target as HTMLInputElement).checked
  }
  for (const role of ['runner', 'chaser'] as const) button('#' + role, () => start(role))
}
/** Display counters without replacing the canvas or intercepting swipes. */
export function hud(bus: Bus, role: Role) {
  const s = strings[lang]
  main.innerHTML = `<aside><div><b>${role === 'runner' ? s.runnerRole : s.chaserRole}</b>
    <b id="time"></b><b id="score"></b></div>
    <div><span>${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><small>${help()}</small>`
  const meter = main.querySelector('meter')!
  const time = main.querySelector('#time')!,
    score = main.querySelector('#score')!,
    gap = main.querySelector('#gap')!
  bus.on('distanceChanged', (e) => {
    time.textContent = Math.ceil((limit - e.tick) / c.hz) + s.s
    score.textContent = Math.floor(e.metres) + s.m + '  🟡 ' + e.coins
    meter.value = 1 - Math.min(1, e.gap / (c.lead * 1.5))
    gap.textContent = e.gap.toFixed(1) + s.m
  })
  bus.on('runEnded', () => {
    main.querySelector('small')!.textContent = s.saving
  })
}
/** End screen after saving. */
export function result(
  role: Role,
  winner: Role,
  coins: number,
  metres: number,
  depth: number,
  saved: boolean,
  retry: () => void,
  back: () => void,
) {
  const s = strings[lang]
  main.innerHTML = `<article><strong>${s.chain} ${depth}</strong>
    <h2>${role === winner ? s.win : s.loss}</h2><p>${winner === 'runner' ? s.escaped : s.tagged}</p>
    <p>${Math.floor(metres)} ${s.m}　•　${s.coins} ${coins}</p>
    <div class="buttons"><button id="retry">${s.retry}</button>
    <button id="back">${s.menu}</button></div><p>${saved ? s.saved : s.error}</p></article>`
  button('#retry', retry)
  button('#back', back)
}
```

### game/src/main.ts

```ts
import './style.css'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { config as c } from './config'
import { course, initial, step } from './simulation'
import { create, load, reader, LocalRecordingStore, type RecordingStore } from './recordings'
import { render } from './render'
import { CameraDirector } from './camera'
import { controls } from './input'
import * as ui from './ui'

const store: RecordingStore = new LocalRecordingStore(localStorage)
let busy = false
let closeMenu = () => {}
function title() {
  const view = render({ runner: load(create('runner')), chaser: load(create('chaser')) }, [])
  let id = 0
  function loop(now: number) {
    view.title(now / 1000)
    id = requestAnimationFrame(loop)
  }
  loop(performance.now())
  closeMenu = () => {
    cancelAnimationFrame(id)
    view.dispose()
  }
  ui.menu(start)
}
async function start(role: Role) {
  if (busy) return
  busy = true
  try {
    const opponent = await store.pickOpponent(role, c.rating)
    const recording = create(role, opponent)
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    const items = course(opponent.seed, other.theme)
    closeMenu()
    closeMenu = () => {}
    play(recording, opponent, render(designs, items, other.theme), items)
  } catch (error) {
    console.error(error)
    ui.menu(start, true)
  } finally {
    busy = false
  }
}
function play(
  recording: RunRecording,
  opponent: RunRecording,
  view: ReturnType<typeof render>,
  items: ReturnType<typeof course>,
) {
  const { role } = recording
  const bus = new Bus()
  const director = new CameraDirector(bus, role, ui.reduceMotion())
  ui.hud(bus, role)
  const pending: Action[] = []
  const detach = controls(view.canvas, (action) => pending.push(action))
  const read = reader(opponent)
  let state = initial(),
    last = performance.now(),
    accumulator = 0
  let saving: Promise<boolean> | undefined
  function tick() {
    const actions = pending.splice(0)
    for (const action of actions) recording.inputs.push([state.tick, action])
    const other = read(state.tick)
    const inputs = role === 'runner' ? { runner: actions, chaser: other } : { runner: other, chaser: actions }
    const next = step(state, items, inputs, role)
    state = next.state
    for (const dispatch of next.events) dispatch(bus.emit.bind(bus))
    if (state.result) {
      detach()
      recording.durationTicks = state.tick
      recording.result = state.result
      saving = store.save(recording).then(
        () => true,
        () => false,
      )
    }
  }
  function frame(now: number) {
    const dt = Math.min(c.frameLimit, (now - last) / 1000)
    last = now
    director.update(dt)
    accumulator += dt * c.hz * director.scale
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
    }
    view.frame(state, role, director.angle, dt)
    if (!state.result || director.active) requestAnimationFrame(frame)
    else {
      view.dispose()
      const a = state[role]
      saving!.then((saved) =>
        ui.result(
          role,
          recording.result,
          a.coins,
          a.z - (role === 'runner' ? c.lead : 0),
          recording.meta.depth,
          saved,
          () => start(role),
          title,
        ),
      )
    }
  }
  requestAnimationFrame(frame)
}
title()
```

### game/src/style.css

```css
*{box-sizing:border-box}
body{height:100dvh;margin:0;background:linear-gradient(var(--sky,#62ccff),#fff6db 53%,#53618a 54%);color:white;
font:700 16px Arial,sans-serif;overflow:hidden;user-select:none;touch-action:none}
canvas,main{position:fixed;inset:0}
main{pointer-events:none;text-align:center}
button,label{pointer-events:auto;cursor:pointer}
header,aside div,.buttons{display:flex;align-items:center;justify-content:space-between;gap:12px}
header,aside{position:absolute;top:max(15px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(94%,900px)}
header b,#lang,strong,aside,small{background:#101f42;border-radius:12px;padding:10px 16px;text-transform:uppercase;
font:bold 14px Arial;letter-spacing:1px;color:white}
i{display:inline-block;width:23px;height:15px;margin-right:9px;vertical-align:-2px;background:linear-gradient(#2090ff 50%,#ffda2e 50%)}
#lang{flex:none;box-shadow:none;border:0}
section{position:absolute;top:11%;width:100%}
h1,h2,button{font:italic 1000 min(14vw,14vh) Arial,sans-serif;letter-spacing:-.06em;
text-transform:uppercase;margin:0;color:white}
h1{transform:rotate(-4deg);-webkit-text-stroke:.08em #101f42;paint-order:stroke fill;
text-shadow:0 .085em #101f42,0 .13em #2362ed;margin-bottom:3vh}
em,h2{color:#ffdc2f}
strong{font-size:clamp(11px,1.8vh,16px);padding:7px 15px}
footer{position:absolute;bottom:0;width:100%;padding:6vh 12px max(3vh,env(safe-area-inset-bottom));
background:linear-gradient(transparent,#101f42da 37%,#101f42)}
.buttons{margin:auto;max-width:560px}
button{color:#101f42;background:#ffdc2f;border:3px solid #101f42;border-radius:16px;
box-shadow:0 6px #101f42;padding:17px 4px;flex:1;font-size:clamp(15px,4vw,25px);letter-spacing:-.035em}
.buttons button+button{background:#fff}
button:active{transform:translateY(4px)}
p,small{white-space:pre-wrap;font-size:clamp(12px,3.4vw,16px);margin:22px 0 12px}
label{font-size:14px;color:#d0ddff}
input{vertical-align:middle;accent-color:#ffdc2f;width:17px;height:17px}
aside{max-width:510px;letter-spacing:0}
aside div+div{margin-top:8px;font-size:11px;color:#ffdd49}
meter{flex:1;min-width:40px;height:15px}
meter::-webkit-meter-optimum-value{background:linear-gradient(90deg,#ffda23,#ff4553)}
small{position:absolute;bottom:3%;left:50%;transform:translateX(-50%);width:max-content;
max-width:97%;text-transform:none;letter-spacing:0;animation:fade 1s 4s forwards}
@keyframes fade{to{opacity:0}}
article{position:absolute;inset:0;background:#101f42;display:grid;align-content:center;justify-items:center;padding:12px}
article .buttons{width:100%;margin-top:20px}
h2{font-size:min(12vw,90px)}
@media(max-height:550px){
section{top:3%}h1{font-size:11vh}section strong{display:none}
footer{padding:10px}button{padding:8px}p{margin:10px 0 4px}
}
```

### game/tests/game.test.ts

```ts
import { expect, it } from 'vitest'
import { config as c, limit } from '../src/config'
import { CameraDirector } from '../src/camera'
import { Bus, type Role, type RunRecording } from '../src/types'
import { create, load, LocalRecordingStore, migrate, reader } from '../src/recordings'
import { actor, caught, course, initial, step } from '../src/simulation'
import { content } from '../src/content'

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
  const items = course(opponent.seed, load(opponent).theme)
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
  const theme = content.themes.get('kyiv-day')
  expect(course(4, theme)).not.toEqual(course(5, theme))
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
it('ends at exactly 3600 untouched ticks', () => {
  let state = initial()
  while (!state.result) state = step(state, [], { runner: [], chaser: [] }).state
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
    items = course(r.seed, load(r).theme)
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
  content.themes.register({ ...theme, id: 'test-map', cityId: 'test-city' })
  content.cosmetics.register({ id: 'test-cap', slot: 'cap', tint: 0x112233 })
  const opponent = create('chaser')
  opponent.cityId = 'test-city'
  opponent.mapThemeId = 'test-map'
  opponent.cosmetics.cap = 'test-cap'
  expect(load(opponent).theme.id).toBe('test-map')
  expect(load(opponent).equipment.find(item => item.slot === 'cap')?.tint).toBe(0x112233)
  expect(create('runner', opponent).cityId).toBe(localAuthor.cityId)
})
```

### game/package.json

```json
{
  "name": "tag-chain",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "test": "vitest run"
  },
  "dependencies": {
    "three": "0.180.0"
  },
  "devDependencies": {
    "@types/three": "0.180.0",
    "typescript": "5.9.3",
    "vite": "7.2.2",
    "vitest": "4.0.8"
  }
}
```

### game/tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vite/client"]
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

### game/vite.config.ts

```ts
import { defineConfig } from 'vite'
/** Allow static hosting below a path. */
export default defineConfig({ base: './' })
```

### game/index.html

```html
<!doctype html>
<html lang="uk">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="theme-color" content="#122145" />
    <title></title>
  </head>
  <body>
    <main></main>
    <script type="module" src="./src/main.ts"></script>
  </body>
</html>
```

### game/README.md

```md
# Tag Chain · Доганялки / У квача

Use Node.js 22.12+ or 24, npm and a WebGL 2 browser. From the directory containing the extracted project, run

    cd game
    npm install
    npm run dev

Open the URL Vite prints. Run `npm test` for Vitest or `npm run build` for strict type checking and static production output. Only three.js ships as a runtime dependency.

## Play

Choose Runner to escape for 60 simulation seconds or Chaser to tag the runner. Switch roles after a result to face a previous player's recording. Retry keeps your role. The language switch on the title screen toggles Ukrainian and English.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Change lanes | Left/right arrows or A/D | Swipe sideways |
| Jump orange or pink barriers | Up, W or Space | Swipe up |
| Slide under blue gates | Down or S | Swipe down |
| Avoid red X blocks | Change lanes | Swipe sideways |

Coins mark safe lanes. A collision costs three metres. A catch requires equal lanes and an absolute gap strictly below 1.15 m after both characters move. A catch on the last tick wins for the chaser. The HUD shows the absolute gap, including after a pass.

The runner camera orbits on a cleared pink barrier, a gap drop of at least 1.5 m in one tick, or the chaser closing to 2.1 m or catching the runner. A one-second orbit uses an eased quarter-speed interval with an eight-second real-time cooldown from its start. Inputs stay active during play. A final orbit can finish after the winning tick. Reduce camera motion disables the orbit and time scaling.

## Code map

- `game/src/main.ts` owns the run, recording store, fixed-step accumulator and teardown.
- `game/src/simulation.ts` generates a seeded course and returns the next state with ordered event dispatches. Each actor has an independent item cursor. The public step never mutates its inputs.
- `game/src/types.ts` defines events and the v1 JSON contract. `game/src/recordings.ts` resolves content, builds five scripted recordings, reads ordered action pairs and implements storage.
- `game/src/config.ts` contains gameplay tunables. Preserve v1 physics, content IDs, course generation and action semantics for reproducibility.
- `game/src/render.ts`, `game/src/models.ts` and `game/src/street.ts` own graphics. Head, torso, feet and fx slots belong to each character. Flee-react and win-dance currently use run motion.
- `game/src/camera.ts` and `game/src/ui.ts` subscribe to the run bus. Input and translated strings are separate.
- `game/tests/game.test.ts` exercises both roles, simulation, storage, content resolution and camera timing.

## Recording contract

The store takes the local role and returns an opposite-role recording. It prefers unused player recordings, then nearest rating, then newest. If none exist it rotates scripted recordings. Local records are append-only under `tag-chain.v1`, with used indices in `tag-chain.v1.used`. Storage is per browser origin and subject to quota. A failed save is reported on the result screen.

Tick zero is the first step. L, R, J and S mean left, right, jump and slide. Equal-tick actions keep insertion order. After the final action the opponent continues without new inputs. The result is the winning role. Depth zero identifies a scripted recording. A new recording carries the course seed, the author's own city, theme and cosmetic IDs. The opponent selects the current street. Kyiv is the only included city.

For v2, retain the v1 interface and change the migration input to a discriminated union. Switch on v, convert older fields explicitly, and pass the current version through. Reject unknown versions. If physics change, retain a version-specific simulation for older inputs and add a fixed-path regression test.

## Add a cosmetic

1. Export a typed Cosmetic from a definition file such as `game/src/berry.ts` with `{ id: 'berry', slot: 'cap', tint: 0xb12c82 }`.
2. Import it in `game/src/content.ts` and register once with `content.cosmetics.register(berry)`.
3. Equip it through `defaults.cap = 'berry'` after registration or set the cap ID on a new recording before load. Keep old IDs registered.

## Add a city map theme

1. Export a MapTheme in a new definition file such as `game/src/lviv.ts`. Give it unique id and cityId values, a palette, nonempty building colours and supported props.
2. Set positive weights keyed by registered obstacle IDs. Preserve the order and weights for published maps.
3. Import the definition in `game/src/content.ts` and call `content.themes.register(lviv)`.
4. Set authorTheme in `game/src/config.ts` to its ID for new local recordings. Update the title city in both tables in `game/src/strings.ts`. Switch roles to see the author's theme.

New obstacles reuse jump, slide or block rules. Register a definition with a stable ID and include it in a new theme's weights. Character definitions set role colours and pattern. The two role IDs are fixed in this MVP.

## Swap in a remote store

1. Implement RecordingStore in `game/src/remote.ts`. Implement async save, list and pickOpponent with the same signatures. Return the opposite role and supply scripted recordings when the remote list is empty.
2. Validate incoming JSON and migrate supported versions at the boundary. Preserve input order, author metadata and seed.
3. In `game/src/main.ts` import RemoteRecordingStore and replace the single store initializer. No changes to simulation, camera or UI are needed.
```

## ASSUMPTIONS

- The opponent keeps the recorded role. The local player takes the opposite role.
- A short recording continues with no further actions.
- Kyiv is the only city. Future themes with different obstacle weights may change how recorded inputs play out.
- A catch on the final tick takes priority over timeout.
- The eight-second cooldown is measured from orbit start in real time.
- The game targets 60 fps. Physical phone performance was not measured.
