import { it, expect } from 'vitest'
import { Route, sets, current } from '../src/routes'
import { create, validate, migrate, versionFor, scriptedRecordings, LocalRecordingStore } from '../src/recordings'
import { encode, unpack, alphabet } from '../src/wire'
import { playback } from '../src/playback'
import type { Action, RunRecording } from '../src/types'
import city1 from './fixtures/city-1.json?raw'
import city2 from './fixtures/city-2.json?raw'
import city3 from './fixtures/city-3.json?raw'
import city4 from './fixtures/city-4.json?raw'

/** A memory store that exposes its raw storage, so a test can check what stays there. */
function local() {
  const data = new Map<string, string>()
  const store = new LocalRecordingStore({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v)
    },
  })
  return { store, data }
}
/** A finished recording on a set, as a run on that set would make it. */
function finished(role: RunRecording['role'], setId: string, inputs: [number, Action][] = []) {
  const r = create(role, { ...create(role === 'runner' ? 'chaser' : 'runner'), setId, seed: 7 })
  Object.assign(r, { durationTicks: 600, inputs, result: 'chaser' })
  return r
}

it('city-9 is city-8 data plus rules 9; new runs stay on city-8', () => {
  expect(current).toBe('city-8')
  const { id: _a, rules: r8, ...eight } = sets.get('city-8')
  const { id: _b, rules: r9, ...nine } = sets.get('city-9')
  expect([r8, r9]).toEqual([8, 9])
  expect(nine).toEqual(eight)
  expect(new Route(1, 'city-9').rules).toBe(9)
})

it('version matrix: v3 on rules <= 8, v4 on rules 9, v2 standalone, v5 nowhere', () => {
  for (let n = 1; n <= 9; n++) {
    const id = 'city-' + n
    const v = n >= 9 ? 4 : 3
    expect(versionFor(id)).toBe(v)
    // create() stamps the version from the set (its own or the opponent's).
    const r = finished('runner', id)
    expect([r.setId, r.v]).toEqual([id, v])
    expect(validate(JSON.parse(JSON.stringify(encode(r))))).toMatchObject({ setId: id, v })
    // The other version on this set and the unknown v5 are rejected.
    expect(() => validate(encode({ ...r, v: v === 3 ? 4 : 3 }))).toThrow()
    expect(() => validate(encode({ ...r, v: 5 as 4 }))).toThrow()
  }
  const legacy = finished('runner', 'city-1')
  Object.assign(legacy, { v: 2, setId: undefined })
  expect(validate(legacy).v).toBe(2)
  for (const v of [2, 3, 4] as const) expect(migrate({ ...legacy, v }).v).toBe(v)
  for (const v of [1, 5, 6]) expect(() => migrate({ ...legacy, v: v as 4 })).toThrow()
  // Unknown set ids stay rejected for v3 and v4 alike.
  for (const v of [3, 4] as const) expect(() => validate({ ...finished('runner', 'city-9'), v, setId: 'city-99' })).toThrow()
  // Default creation stays v3 on the current set.
  expect(create('chaser')).toMatchObject({ v: 3, setId: 'city-8' })
})

it('the store skips v5, v4 on city-8 and v3 on city-9 without deleting them, and lists v3 and v4', async () => {
  const { store, data } = local()
  const v3 = finished('runner', 'city-8', [[5, 'L']])
  const v4 = finished('runner', 'city-9', [[5, 'S']])
  const v5 = { ...encode(v4), v: 5, future: 'field' }
  const wrong = [encode({ ...v4, setId: 'city-8' }), encode({ ...v3, setId: 'city-9' })]
  data.set('tag-chain.v3', JSON.stringify([v5, ...wrong]))
  await store.save(v3)
  await store.save(v4)
  const listed = (await store.list()).filter((r) => r.meta.depth > 0)
  expect(listed).toEqual([v3, v4])
  // Everything stays in storage, in order, unchanged.
  const raw = JSON.parse(data.get('tag-chain.v3')!)
  expect(raw).toEqual([v5, ...wrong, encode(v3), encode(v4)])
  // A further save appends behind the unreadable entries instead of replacing them.
  await store.save(v3)
  expect(JSON.parse(data.get('tag-chain.v3')!).slice(0, 3)).toEqual([v5, ...wrong])
  // Matchmaking stays on the current set: the city-9 recording is not offered yet.
  expect(await store.pickOpponent('chaser', 1000)).toMatchObject({ setId: 'city-8', v: 3 })
})

it('wire round-trip v4: S is code 3, same bytes as v3 for the other actions', () => {
  expect(alphabet).toEqual(['L', 'R', 'J', 'S'])
  const inputs: [number, Action][] = [
    [0, 'S'],
    [0, 'L'],
    [1, 'S'],
    [31, 'R'],
    [32, 'J'],
    [4000, 'S'],
    [107999, 'S'],
  ]
  const r = finished('runner', 'city-9', inputs)
  r.durationTicks = 108000
  const wire = encode(r)
  expect(typeof wire.inputs).toBe('string')
  expect(unpack(wire as unknown as RunRecording)).toEqual(r)
  expect(validate(JSON.parse(JSON.stringify(wire)))).toEqual(r)
  // Delta 0 with S is the single byte 3; delta 1 with S is 4 + 3 = 7.
  const bytes = [...atob(String(wire.inputs))].map((b) => b.charCodeAt(0))
  expect(bytes.slice(0, 3)).toEqual([3, 0, 7])
  // v3 and v4 share the wire byte for byte.
  expect(encode({ ...r, v: 3, setId: 'city-8' }).inputs).toBe(wire.inputs)
})

it('a v4 pair plays back on city-9 from the wire, deterministically', () => {
  const runner = scriptedRecordings(false, 'city-9').find((r) => r.role === 'runner')!
  expect(runner).toMatchObject({ v: 4, setId: 'city-9' })
  const chaser = create('chaser', runner)
  Object.assign(chaser, {
    durationTicks: 900,
    result: 'chaser',
    inputs: [
      [60, 'S'],
      [120, 'L'],
      [121, 'S'],
      [400, 'R'],
      [700, 'S'],
    ],
  })
  expect(chaser).toMatchObject({ v: 4, setId: 'city-9', seed: runner.seed })
  const end = playback(runner, chaser)
  expect(end.result).not.toBeNull()
  const wire = (r: RunRecording) => validate(JSON.parse(JSON.stringify(encode(r))))
  expect(playback(wire(runner), wire(chaser))).toEqual(end)
  // Shell only (until the simulation reads S): the same pair as v3 on city-8 without S ends the same way.
  const strip = (r: RunRecording) => ({ ...r, v: 3 as const, setId: 'city-8', inputs: r.inputs.filter(([, a]) => a !== 'S') })
  expect(playback(strip(runner), strip(chaser))).toEqual(end)
}, 60000)

it('fixtures city-1 to city-4 stay byte-identical (sha256 pinned; the files are ASCII, so the text is the bytes)', async () => {
  const pins: [string, string][] = [
    [city1, '28f0c4725f8b67a05fe3941b092518ec38a41fa95fff3ec0597ec623eb37f975'],
    [city2, '9242bc1ffa691dcb8a8d2c991f7ce6e6e99293bfa490a04ae352363ed838e2b2'],
    [city3, '92df13ec47eac1b97a748b51542460bc3fdb35f2ca0b50ff01204831147d47bf'],
    [city4, 'e6dacb4d9b1c97de09f24e8eaceb9697946baac4dc7c940b825c5bd4f51b4cf3'],
  ]
  for (const [text, sha] of pins) {
    expect(/^[\x00-\x7f]*$/.test(text)).toBe(true)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
    expect([...hash].map((b) => b.toString(16).padStart(2, '0')).join('')).toBe(sha)
  }
})
