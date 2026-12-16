import { expect, it } from 'vitest'
import * as T from 'three'
import { particleCap, particles, type Kind, type Seen } from '../src/visual/particles'

const kinds: Kind[] = ['dust', 'spark', 'trail', 'cash']
it('has no pool on lite and caps medium and max', () => {
  expect(particles('lite')).toBeUndefined()
  expect(particleCap('medium')).toBe(24)
  expect(particleCap('max')).toBe(64)
  const p = particles('max')!
  expect(p.mesh.geometry.index!.count / 3).toBe(2)
  expect(p.cap * 2).toBeLessThanOrEqual(128)
  const m = p.mesh.material as T.ShaderMaterial
  expect(m.depthWrite).toBe(false)
  expect(Object.values(m).some((v) => v instanceof T.Texture)).toBe(false)
})
for (const tier of ['medium', 'max'] as const)
  it(tier + ' never allocates after warm-up and never exceeds the cap', () => {
    const p = particles(tier)!
    const mesh = p.mesh,
      geometry = mesh.geometry,
      matrix = mesh.instanceMatrix,
      matrixArray = matrix.array,
      tint = geometry.getAttribute('tint'),
      tintArray = tint.array,
      arrays = [...p.arrays]
    for (let i = 0; i < 1000; i++) {
      p.emit(kinds[i % 4], i * 0.1, 0, i, i)
      p.update(i % 3 === 0 ? 0 : 1 / 60)
      expect(mesh.count).toBeLessThanOrEqual(p.cap)
    }
    expect(mesh.count).toBeGreaterThan(0)
    expect(p.mesh).toBe(mesh)
    expect(mesh.geometry).toBe(geometry)
    expect(mesh.instanceMatrix).toBe(matrix)
    expect(mesh.instanceMatrix.array).toBe(matrixArray)
    expect(geometry.getAttribute('tint')).toBe(tint)
    expect(tint.array).toBe(tintArray)
    p.arrays.forEach((a, i) => expect(a).toBe(arrays[i]))
    expect(matrixArray.length).toBe(p.cap * 16)
  })
it('expires particles, hides the mesh with none alive and keeps them still at dt 0', () => {
  const p = particles('max')!
  p.emit('dust', 0, 0, 0, 1)
  p.update(0)
  expect(p.mesh.count).toBe(6)
  expect(p.mesh.visible).toBe(true)
  const before = Array.from(p.mesh.instanceMatrix.array)
  p.update(0)
  expect(Array.from(p.mesh.instanceMatrix.array)).toEqual(before)
  p.update(0.3)
  expect(p.mesh.count).toBe(6)
  for (let i = 0; i < 10; i++) p.update(0.1)
  expect(p.mesh.count).toBe(0)
  expect(p.mesh.visible).toBe(false)
})
const who = (hit = 0, wallet = 0, dashT = 0) => ({ hit, wallet, dashT })
function play(p: NonNullable<ReturnType<typeof particles>>) {
  const r = new T.Vector3(0, 0, 10),
    c = new T.Vector3(0, 0, 6)
  const out: number[][] = []
  for (let tick = 0; tick < 120; tick++) {
    const state: Seen = {
      tick,
      result: tick >= 100 ? 'chaser' : null,
      runner: who(tick >= 20 && tick < 40 ? 40 - tick : 0, tick >= 50 ? 5 : 0, tick >= 60 && tick < 80 ? 1 : 0),
      chaser: who(),
    }
    r.z += 0.1
    c.z += 0.12
    p.watch(state, r, c, 1 / 60)
    out.push([p.mesh.count, ...Array.from(p.mesh.instanceMatrix.array.slice(0, 16 * p.mesh.count))])
  }
  return out
}
it('emits from state changes only, the same way for the same inputs', () => {
  const a = particles('max')!,
    b = particles('max')!
  const first = play(a)
  expect(play(b)).toEqual(first)
  // Nothing before the hit at tick 20; dust on the hit; cash at 50; sparks on the catch at 100.
  expect(first[19][0]).toBe(0)
  expect(first[20][0]).toBe(6)
  expect(first[50][0]).toBeGreaterThanOrEqual(6)
  expect(first[100][0]).toBeGreaterThanOrEqual(10)
  // A rewind (tick going back) sets a new baseline and emits nothing.
  const c = particles('medium')!
  c.watch({ tick: 5, result: null, runner: who(9, 9), chaser: who() }, new T.Vector3(), new T.Vector3(), 0)
  expect(c.mesh.count).toBe(0)
  c.watch({ tick: 1, result: 'chaser', runner: who(30, 30), chaser: who(5, 5) }, new T.Vector3(), new T.Vector3(), 0)
  expect(c.mesh.count).toBe(0)
  c.watch({ tick: 2, result: 'chaser', runner: who(29, 30), chaser: who(4, 5) }, new T.Vector3(), new T.Vector3(), 0)
  expect(c.mesh.count).toBe(0)
})
it('leaves a short trail only while an actor dashes', () => {
  const p = particles('max')!,
    at = new T.Vector3()
  for (let tick = 0; tick < 10; tick++) p.watch({ tick, result: null, runner: who(), chaser: who() }, at, at, 1 / 60)
  expect(p.mesh.count).toBe(0)
  for (let tick = 10; tick < 20; tick++) p.watch({ tick, result: null, runner: who(0, 0, 1), chaser: who() }, at, at, 1 / 60)
  expect(p.mesh.count).toBe(5)
  for (let tick = 20; tick < 60; tick++) p.watch({ tick, result: null, runner: who(), chaser: who() }, at, at, 1 / 60)
  expect(p.mesh.count).toBe(0)
})
