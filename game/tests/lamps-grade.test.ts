// S9 (view only): lamp glow over the lamp heads per tier (G4) and the per-place grade and haze table (G6).
import { expect, it } from 'vitest'
import * as T from 'three'
import { Route, current, segments } from '../src/routes'
import { scenery } from '../src/scenery'
import { gradeOf, grades, places } from '../src/places'
import { lampCap, lampGlow } from '../src/visual/lampglow'
import type { StreetLook } from '../src/look'

it('grade table has one entry for every place, and released street types keep the neutral look', () => {
  for (const p of places.all()) {
    const g = grades[p.id]
    expect(g, p.id).toBeDefined()
    expect(g.exposure).toBeGreaterThan(0.9)
    expect(g.exposure).toBeLessThan(1.1)
    expect(g.mix).toBeGreaterThanOrEqual(0)
    expect(g.mix).toBeLessThanOrEqual(0.1)
  }
  expect(Object.keys(grades).sort()).toEqual(places.all().map((p) => p.id).sort())
  for (const id of ['street', 'pavement', 'crossing', 'turn']) expect(gradeOf(id)).toEqual({ exposure: 1, haze: 0xffffff, mix: 0 })
})

it('lamp glow count per tier: lite 0, medium 12, max 24', () => {
  expect([lampCap('lite'), lampCap('medium'), lampCap('max')]).toEqual([0, 12, 24])
})

it('never more instances than the cap, nearest ahead first, hidden while the night factor is 0', () => {
  for (const cap of [12, 24]) {
    const glow = lampGlow(cap)
    for (let d = 0; d < 400; d += 6) glow.add(d, 1, 4.7, -d)
    glow.commit(100)
    expect(glow.mesh.count).toBe(cap)
    expect(glow.mesh.instanceMatrix.count).toBe(cap)
    const m = new T.Matrix4()
    glow.mesh.getMatrixAt(0, m)
    // First head at or past 100 - 6 (heads behind the camera are skipped).
    expect(-m.elements[14]).toBe(96)
    expect(glow.mesh.visible).toBe(false)
    glow.fade(0.6)
    expect(glow.mesh.visible).toBe(true)
    glow.fade(0)
    expect(glow.mesh.visible).toBe(false)
    glow.dispose()
  }
  const none = lampGlow(0)
  none.add(0, 0, 4, 0)
  none.commit(0)
  none.fade(1)
  expect(none.mesh.count).toBe(0)
  expect(none.mesh.visible).toBe(false)
})

it('scenery lights lamp heads on medium and max only, within the tier cap, one mesh, no texture', () => {
  const r = new Route(5, current)
  r.typeAt = () => segments.get('street')
  const map = new T.Texture()
  const look = { asphalt: map, paving: map, facades: map } as unknown as StreetLook
  const counts: number[] = []
  for (const tier of ['lite', 'medium', 'max'] as const) {
    const scene = new T.Scene()
    const city = scenery(scene, r, tier, tier === 'lite' ? undefined : look)
    r.focus(150)
    city.rebuild(150)
    city.glow(1)
    const glow = scene.getObjectByName('lamp-glow') as T.InstancedMesh
    expect(scene.children.filter((n) => n.name === 'lamp-glow')).toHaveLength(1)
    expect(glow.count).toBeLessThanOrEqual(lampCap(tier))
    expect((glow.material as T.ShaderMaterial).depthWrite).toBe(false)
    expect(Object.values((glow.material as T.ShaderMaterial).uniforms).some((u) => u.value instanceof T.Texture)).toBe(false)
    expect(glow.geometry.index!.count / 3).toBe(2)
    counts.push(glow.count)
    expect(glow.visible).toBe(glow.count > 0)
    city.glow(0)
    expect(glow.visible).toBe(false)
    city.dispose()
  }
  expect(counts).toEqual([0, 12, 24])
})
