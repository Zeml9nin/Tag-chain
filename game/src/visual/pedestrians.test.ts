import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { content } from '../content'
import { crowd, people } from '../crowd'
import { segments, Route } from '../routes'
import { pose } from '../world'
import { streetFor } from './tiers'
import { pedestrians } from './pedestrians'
import { womanOutfit } from './human'

function make(max: boolean) {
  return pedestrians(new T.Scene(), max, { attach: vi.fn() })
}
type Body = ReturnType<typeof make>['bodies'][number]

// Reconstruct instance zero from the same weighted bone matrices sent to the vertex stage.
function vertices({ mesh, palette }: Body) {
  expect(mesh.count).toBeGreaterThan(0)
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  const root = new T.Matrix4()
  mesh.getMatrixAt(0, root)
  const matrices = Array.from({ length: 13 }, (_, j) => new T.Matrix4().fromArray(palette, 16 * j))
  const p = new T.Vector3(), q = new T.Vector3()
  return (i: number) => {
    p.setScalar(0)
    for (let j = 0; j < 4; j++) {
      const w = skinWeight.getComponent(i, j)
      if (w) p.addScaledVector(q.fromBufferAttribute(position, i).applyMatrix4(matrices[skinIndex.getComponent(i, j)]), w)
    }
    return p.applyMatrix4(root)
  }
}

it('keeps the planted sole on the road as the instance advances', () => {
  for (const max of [false, true]) {
    const batch = make(max)
    const body = batch.bodies[0]
    const { position, skinIndex } = body.mesh.geometry.attributes
    const sole = Array.from({ length: position.count }, (_, i) => i)
      .filter(i => skinIndex.getX(i) === 9 && position.getY(i) < 0.005)
    expect(sole.length).toBeGreaterThan(2)
    const initial: T.Vector3[] = []
    let drift = 0, height = 0
    for (let i = 0; i <= 30; i++) {
      const distance = (0.05 + i / 60) * 1.16 * womanOutfit.scale
      batch.begin()
      batch.put('walker', 0, 0, -distance, 0, distance, 0)
      batch.end()
      const vertex = vertices(body)
      sole.forEach((v, j) => {
        const p = vertex(v)
        if (!i) initial.push(p.clone())
        drift = Math.max(drift, p.distanceTo(initial[j]))
        height = Math.max(height, Math.abs(p.y))
      })
    }
    expect(drift).toBeLessThan(0.01)
    expect(height).toBeLessThan(0.01)
    batch.dispose()
  }
})

it('batches repeated people without another draw for each copy', () => {
  for (const max of [false, true]) {
    const batch = make(max)
    const draws = () => {
      const live: T.Mesh[] = []
      batch.group.traverse(n => {
        if (n instanceof T.Mesh && (!(n instanceof T.InstancedMesh) || n.count > 0)) live.push(n)
      })
      return live
    }
    function render(count: number, kind: Parameters<typeof batch.put>[0], index: number) {
      batch.begin()
      for (let i = 0; i < count; i++) expect(batch.put(kind, i, 0, 0, 0, i, 0)).toBe(true)
      batch.end()
      expect(batch.bodies[index].mesh.count).toBe(count)
      return draws()
    }
    const kinds = ['walker', 'officer', 'grandmother', 'runner'] as const
    kinds.forEach((kind, index) => {
      const first = render(1, kind, index)
      expect(first.length).toBe(2)
      expect(first.every(m => m instanceof T.InstancedMesh && !Array.isArray(m.material))).toBe(true)
      const repeated = render(5, kind, index)
      expect(repeated.length).toBe(first.length)
      repeated.forEach((m, i) => expect(m).toBe(first[i]))
      expect(render(0, kind, index)).toHaveLength(0)
    })
    batch.dispose()
  }
})

it('fits blockers within the narrowest lane around the current visual centre', () => {
  const width = Math.min(...segments.all().map(s => s.width))
  for (const max of [false, true]) {
    const batch = make(max)
    for (const kind of ['officer', 'grandmother'] as const) {
      const body = batch.bodies[kind === 'officer' ? 1 : 2]
      let extent = 0
      for (const side of [-1, 1]) {
        const item = { lane: side, obstacle: content.obstacles.get(kind === 'officer' ? 'navy' : 'scarf'), z: 0, moves: [{ tick: 100, lane: 0 }] }
        for (let tick = 99; tick <= 110; tick++) {
          const { lane, slide, lean } = pose(item, tick)
          // Collision selects the destination immediately. Presentation interpolates for nine ticks.
          const x = (lane + slide) * width
          batch.begin()
          expect(batch.put(kind, x, 0, 0, slide ? side * Math.PI / 2 : Math.PI,
            slide ? Math.abs(x - side * width) : NaN, 0, lean, 0, 0, kind === 'grandmother' ? 1 : 0)).toBe(true)
          batch.end()
          const vertex = vertices(body)
          for (let i = 0; i < body.mesh.geometry.attributes.position.count; i++)
            extent = Math.max(extent, Math.abs(vertex(i).x - x))
        }
      }
      expect(extent).toBeGreaterThan(0.2)
      expect(extent).toBeLessThanOrEqual(width / 2)
    }
    batch.dispose()
  }
})

it('reproduces a seeded pose after unrelated animation', () => {
  const batch = make(false)
  const sample = (seed: number) => {
    batch.begin()
    batch.put('walker', 0, 0, 0, 0, 1.7, 0.5, 0, 0, 0, 0, 2, seed, 0.3)
    batch.end()
    return batch.bodies[0].palette.slice(0, 13 * 16)
  }
  const first = sample(3)
  expect(sample(7)).not.toEqual(first)
  expect(sample(3)).toEqual(first)
  batch.dispose()
})

it('keeps Lite outside street loading and draws the original blocks and 70-triangle head', () => {
  const map = new T.Texture()
  expect(streetFor('lite', { asphalt: map, paving: map, facades: map } as Parameters<typeof streetFor>[1])).toBe(false)
  const scene = new T.Scene()
  const cast = people(scene, false, undefined, undefined, undefined, 'lite')
  cast.begin()
  cast.person(content.obstacles.get('navy'), 0, -5, 0, 0)
  cast.end()
  const live = scene.children.filter(m => m.visible) as T.InstancedMesh[]
  expect(live.map(m => m.geometry.index!.count / 3)).toEqual([12, 70])
  expect(live[1].count).toBe(1)
  const route = new Route(3, 'city-5')
  route.focus(0)
  const draw = crowd(new T.Scene(), route, false, undefined, undefined, undefined, 'lite')
  const batch = make(false)
  const put = vi.spyOn(batch, 'put')
  draw(0, 0, 12, { x: 0, z: 5 }, undefined, batch)
  expect(put).not.toHaveBeenCalled()
  batch.dispose()
})

it('releases the instanced meshes, geometry and materials when the run ends', () => {
  const batch = make(true)
  const releases = new Map<T.Material | T.BufferGeometry | T.InstancedMesh, ReturnType<typeof vi.fn>>()
  batch.group.traverse(n => {
    if (n instanceof T.InstancedMesh) {
      for (const resource of [n, n.geometry, n.material as T.Material]) {
        if (releases.has(resource)) continue
        const released = vi.fn()
        releases.set(resource, released)
        resource.addEventListener('dispose', released)
      }
    }
  })
  expect(releases.size).toBeGreaterThan(0)
  const resources = [...batch.bodies.map(b => b.skeleton), ...batch.textures]
  const rigs = resources.map(r => vi.spyOn(r, 'dispose'))
  batch.dispose()
  expect(batch.group.parent).toBeNull()
  for (const disposed of rigs) expect(disposed).toHaveBeenCalledOnce()
  for (const released of releases.values()) expect(released).toHaveBeenCalledOnce()
})

it('switches from the original figures only after warmup and turns near heads toward the runner', () => {
  for (const max of [false, true]) {
    const scene = new T.Scene()
    const cast = people(scene, true, undefined, undefined, undefined, max ? 'max' : 'medium')
    const batch = make(max)
    const officer = content.obstacles.get('navy')
    const limit = max ? 25 : 14
    const path = (x: number, d: number) => ({ x, z: -d, yaw: 0 })
    cast.begin(path)
    cast.person(officer, 0, -4, 0, 0)
    cast.end()
    expect(batch.bodies[1].mesh.count).toBe(0)
    expect((scene.children[2] as T.InstancedMesh).count).toBe(1)
    for (const x of [-2, 2]) {
      cast.begin(path, undefined, 0, undefined, batch, { x, z: 0 })
      cast.person(officer, 0, -4, 0, 0)
      cast.person(officer, 0, -limit, 0, 0)
      cast.person(officer, 0, -limit - 0.01, 0, 0)
      cast.end()
      expect(batch.bodies[1].mesh.count).toBe(2)
      const facing = new T.Vector3(0, 0, -1).transformDirection(
        new T.Matrix4().fromArray(batch.bodies[1].palette, 2 * 16).premultiply(new T.Matrix4().makeRotationY(Math.PI)))
      expect(facing.x).toBeCloseTo(x / Math.hypot(x, 4), 2)
    }
    batch.dispose()
  }
})

it('keeps a detailed walker on the camera side of the pavement in the captured run', () => {
  const route = new Route(56, 'city-5')
  route.focus(1104)
  expect(route.typeAt(10).id).toBe('pavement')
  for (const max of [false, true]) {
    const scene = new T.Scene()
    const draw = crowd(scene, route, true, undefined, undefined, undefined, max ? 'max' : 'medium')
    const batch = make(max)
    draw(1104, 0, 100, { x: 0, z: -1099 }, undefined, batch)
    const matrix = new T.Matrix4()
    const walker = batch.bodies[0].mesh
    let close = false
    for (let i = 0; i < walker.count; i++) {
      walker.getMatrixAt(i, matrix)
      if (Math.abs(matrix.elements[12] - 4.1) < 0.01 && Math.abs(matrix.elements[14] + 1109.8) < 0.01) close = true
    }
    expect(close).toBe(true)
    batch.dispose()
  }
})

import { joggerOutfit } from './pedestrians'
import { runnerOutfit as hero } from './human'
it('a background jogger does not wear the hero runner outfit', () => {
  expect(joggerOutfit.cap).toBeUndefined()
  expect(joggerOutfit.coat.color).not.toBe(hero.coat.color)
  expect(joggerOutfit.legs.color).not.toBe(hero.legs.color)
})

it('stands on both flat feet with relaxed arms close to the coat', () => {
  for (const max of [false, true]) {
    const batch = make(max)
    for (const [kind, index] of [['officer', 1], ['walker', 0], ['grandmother', 2]] as const) {
      batch.begin()
      batch.put(kind, 0, 0, 0, 0, NaN, 0)
      batch.end()
      const body = batch.bodies[index]
      const vertex = vertices(body)
      const { position, skinIndex } = body.mesh.geometry.attributes
      const scale = [0.95, 1, 0.9][index]
      let sole = 0, low = Infinity, hand = 0
      for (let i = 0; i < position.count; i++) {
        const bone = skinIndex.getX(i)
        const p = vertex(i)
        if ((bone === 9 || bone === 12) && position.getY(i) < 0.005) sole = Math.max(sole, Math.abs(p.y))
        low = Math.min(low, p.y)
        // Left hand: the right one may carry a bag.
        if (bone === 4 && position.getY(i) < 0.95) hand = Math.max(hand, Math.abs(p.x))
      }
      expect(sole).toBeLessThan(0.01)
      expect(low).toBeGreaterThan(-0.01)
      expect(hand / scale).toBeLessThan(0.31)
    }
    batch.dispose()
  }
})

it('puts one soft contact patch under each near person', () => {
  const batch = make(true)
  batch.begin()
  batch.put('officer', 1, 0.2, -3, 0, NaN, 0)
  batch.put('walker', -1, 0, -4, 0, 2, 0)
  batch.end()
  expect(batch.patches.count).toBe(2)
  const m = new T.Matrix4()
  batch.patches.getMatrixAt(0, m)
  expect(m.elements[13]).toBeCloseTo(0.214, 3)
  expect(batch.patches.material.transparent).toBe(true)
  expect(batch.patches.material.depthWrite).toBe(false)
  batch.dispose()
})

it('dresses a near walker in the colours and fabric of her far figure', () => {
  const map = new T.Texture()
  const batch = pedestrians(new T.Scene(), false, { attach: vi.fn() }, { cast: map, cloth: map, faces: map })
  batch.begin()
  batch.put('walker', 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 'puffer')
  batch.put('runner', 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 'hoodie-pixel')
  batch.end()
  const red = new T.Color(0xd23a4a)
  const coat = batch.bodies[0].mesh.geometry.getAttribute('coat')
  expect([coat.getX(0), coat.getY(0), coat.getZ(0)]).toEqual([red.r, red.g, red.b].map(v => Math.fround(v)))
  expect(coat.getW(0)).toBe(6)
  // Pixel-pattern hoodie: the jogger samples the cloth sheet's pattern.
  expect(batch.bodies[3].mesh.geometry.getAttribute('coat').getW(0)).toBe(16)
  // The officer's uniform is the cloth sheet's pixel pattern, and he carries no sleeve patch.
  const surf = batch.bodies[1].mesh.geometry.getAttribute('surf')
  let cloth = 0
  for (let i = 0; i < surf.count; i++) if (surf.getW(i) === 2) cloth++
  expect(cloth / surf.count).toBeGreaterThan(0.4)
  batch.dispose()
})

it('wears the pixel-pattern uniform on every officer on the photo tiers and keeps Lite as it was', () => {
  const colours = (photo: boolean) => {
    const scene = new T.Scene()
    const cast = people(scene, photo, undefined, undefined, undefined, photo ? 'medium' : 'lite')
    cast.begin((x: number, d: number) => ({ x, z: -d, yaw: 0 }))
    cast.person(content.obstacles.get('leather'), 0, -40, 0, 0)
    cast.end()
    const blocks = scene.children[0] as T.InstancedMesh
    const out = new Set<number>()
    const c = new T.Color()
    for (let i = 0; i < blocks.count; i++) {
      blocks.getColorAt(i, c)
      out.add(c.getHex())
    }
    return out
  }
  const photo = colours(true)
  expect([...photo].some(c => [0x414832, 0xa6a16c, 0x59613d, 0xc0b984].includes(c))).toBe(true)
  for (const patch of [0x1374ea, 0xffd632]) expect(photo.has(patch)).toBe(false)
  const lite = colours(false)
  expect([...lite].some(c => [0x414832, 0xa6a16c, 0x59613d, 0xc0b984].includes(c))).toBe(false)
})

it('gives the near slots to the people nearest the camera', () => {
  const scene = new T.Scene()
  const cast = people(scene, true, undefined, undefined, undefined, 'medium')
  const batch = make(false)
  const officer = content.obstacles.get('navy')
  const path = (x: number, d: number) => ({ x, z: -d, yaw: 0 })
  const frame = () => {
    cast.begin(path, { x: 0, z: 0 }, 0, undefined, batch, { x: 0, z: -6 })
    // Farthest first: draw order alone would hand the slots to the far end.
    for (let d = 13; d >= 2; d--) cast.person(officer, 0, -d, 0, 0)
    cast.end()
  }
  frame()
  frame()
  const m = new T.Matrix4()
  const placed: number[] = []
  for (let i = 0; i < batch.bodies[1].mesh.count; i++) {
    batch.bodies[1].mesh.getMatrixAt(i, m)
    placed.push(-m.elements[14])
  }
  expect(placed.sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8])
  batch.dispose()
})
