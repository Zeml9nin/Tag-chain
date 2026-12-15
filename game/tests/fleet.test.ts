import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { batch, cars, carType, scheme, size } from '../src/visual/fleet'
import { sedan, van, vanDoor, vanDoorPanel } from '../src/visual/vehicles'
import { streetFor } from '../src/visual/tiers'
import { vanState } from '../src/crowd'
import { release } from '../src/render'

const at = { x: 0, z: 0, yaw: 0 }
const type = cars.get('sedan')
it('chooses reproducible vehicles and paints independent of draw order', () => {
  const keys = Array.from({ length: 500 }, (_, i) => i)
  const pick = (key: number) => {
    const t = carType(7, key)
    return [t.id, scheme(7, key, t)]
  }
  const first = keys.map(pick)
  expect(keys.reverse().map(pick).reverse()).toEqual(first)
  expect(new Set(first.map((x) => x.join())).size).toBe(16)
  expect(keys.some((k) => carType(8, k) !== carType(7, k))).toBe(true)
})
it('keeps Lite outside vehicle loading', () => {
  const map = new T.Texture()
  expect(streetFor('lite', { asphalt: map, paving: map, facades: map } as Parameters<typeof streetFor>[1])).toBe(false)
})
for (const tier of ['medium', 'max'] as const) {
  const detail = tier === 'max' ? 2 : 1
  it(tier + ' draws every type at its real length, centred on the footprint, and within a lane in width', () => {
    const shape = sedan(true, 0xffffff, detail)
    const truck = van(true, detail)
    console.log(
      tier,
      'car',
      shape.triangles + (shape.glass?.triangles ?? 0),
      'van',
      truck.triangles + (truck.glass?.triangles ?? 0) + vanDoorPanel(true).triangles,
    )
    const layers = shape.glass ? [shape.build(), shape.glass.build()] : [shape.build()]
    for (const t of cars.all()) {
      const scale = size(t, layers)
      let w = 0,
        front = 0,
        rear = 0
      for (const g of layers) {
        const pos = g.getAttribute('position'),
          cell = g.getAttribute('cell')
        for (let i = 0; i < pos.count; i++) {
          const z = pos.getZ(i)
          const dz =
            cell.getX(i) === 8
              ? T.MathUtils.smoothstep(z, 0.45, 1.05) *
                T.MathUtils.lerp(t.profile[1], t.profile[0], T.MathUtils.smoothstep(pos.getY(i), 0.94, 1.36))
              : 0
          w = Math.max(w, Math.abs(pos.getX(i)) * scale.x)
          front = Math.max(front, -(z + dz) * scale.z)
          rear = Math.max(rear, (z + dz) * scale.z)
        }
      }
      // Mirrors included, the widest car stays inside the narrowest blocking lane (courtyard, 2.2 m).
      expect(w).toBeLessThanOrEqual(1.1)
      expect(Math.max(front, rear)).toBeCloseTo(t.length / 2, 2)
      // Centred on the footprint within 10 cm (the model's bumpers are not quite symmetric).
      expect(Math.abs(front - rear)).toBeLessThan(0.1)
    }
  })
  it(tier + ' keeps constant draw batches and releases instances, surfaces and shadows', () => {
    const texture = new T.Texture()
    const fleet = batch(sedan(true, 0xffffff, detail), tier, false, texture)
    const layers = fleet.group.children as T.InstancedMesh[]
    const dispose = vi.fn()
    for (const mesh of layers) {
      mesh.addEventListener('dispose', dispose)
      mesh.geometry.addEventListener('dispose', dispose)
      ;(mesh.material as T.Material).addEventListener('dispose', dispose)
    }
    texture.addEventListener('dispose', dispose)
    for (const count of [1, 12, 0]) {
      fleet.begin()
      for (let i = 0; i < count; i++) fleet.put(at, 0, 0, i, type, 0xffffff)
      fleet.end()
      expect(layers.length).toBe(detail + 1)
      expect(layers.every((m) => m.count === count)).toBe(true)
      if (count > 1) expect(layers[0].geometry.getAttribute('drive').getX(1)).toBeGreaterThan(0)
    }
    release(fleet.group)
    expect(dispose).toHaveBeenCalledTimes(layers.length * 3 + 1)
  })
  it(tier + ' slides the van panel with the simulation on both sides within the kerb rectangle', () => {
    const b = batch(van(true, detail), tier, true, new T.Texture())
    for (const side of [-1, 1]) {
      const v = { side, z: 0, roll: 0, stop: 90, open: 120, officers: [] }
      for (const tick of [120, 129, 138]) {
        const { door, x } = vanState(v, tick)!
        b.begin()
        b.put({ ...at, x }, 0, (side * Math.PI) / 2, 0, type, 0xffffff, -side, door)
        b.end()
        b.group.updateMatrixWorld()
        const meshes = b.group.children as T.InstancedMesh[]
        const panel = meshes[meshes.length - 1]
        const m = new T.Matrix4()
        panel.getMatrixAt(0, m)
        m.premultiply(panel.matrixWorld)
        expect(m.elements[12]).toBeCloseTo(x + side * door * vanDoor.slide * 0.98)
        expect(m.elements[14]).toBeCloseTo(0.83 * vanDoor.out * Math.min(1, door * 4))
        for (const mesh of meshes) {
          if (mesh.material instanceof T.MeshBasicMaterial) continue
          mesh.getMatrixAt(0, m)
          mesh.geometry.computeBoundingBox()
          const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m.premultiply(mesh.matrixWorld))
          expect(Math.max(box.max.x - x, x - box.min.x)).toBeLessThanOrEqual(2.6)
          expect(Math.max(box.max.z, -box.min.z)).toBeLessThanOrEqual(1)
        }
      }
    }
    release(b.group)
  })
}
