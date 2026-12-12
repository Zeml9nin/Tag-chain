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
