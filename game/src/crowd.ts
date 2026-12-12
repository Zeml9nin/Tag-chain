import * as T from 'three'
import { content } from './content'
import { config as c } from './config'
import { pose, type Item } from './world'
import type { Obstacle } from './registry'

function batch(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const part = new T.Object3D(),
    tint = new T.Color()
  return {
    mesh,
    put(x: number, y: number, z: number, w: number, h: number, d: number, color: number, roll = 0, pitch = 0) {
      part.position.set(x, y, z)
      part.scale.set(w, h, d)
      part.rotation.set(pitch, 0, roll)
      part.updateMatrix()
      mesh.setMatrixAt(mesh.count, part.matrix)
      mesh.setColorAt(mesh.count++, tint.setHex(color))
    },
    flush() {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}
function bundleGeometry() {
  const box = new T.BoxGeometry()
  const uv = box.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4)
    uv.setXY(i, (face < 2 || face > 3 ? 0.51 : 0.01) + uv.getX(i) * 0.48, 0.51 + uv.getY(i) * 0.48)
  }
  return box
}
const clamp = (x: number) => Math.max(0, Math.min(1, x))
/** One shared animated cast for both street looks, batched by material. */
export function crowd(scene: T.Scene, items: Item[], photo: boolean, map?: T.Texture) {
  const solid = new T.MeshLambertMaterial()
  const blocks = batch(scene, new T.BoxGeometry(), solid, 768)
  const curves = photo ? batch(scene, new T.SphereGeometry(0.5, 8, 6), solid, 300) : blocks
  const cash = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 8)
  const add = blocks.put,
    round = curves.put
  const skin = 0xf0af82,
    dark = 0x222536,
    cream = 0xffecd4
  function person(def: Obstacle, x: number, z: number, walk: number, lean: number, swing = 0, fall = 0) {
    const { id, color } = def
    const police = def.kind === 'officer'
    const coat = ['cap', 'scarf', 'beret', 'trench'].includes(id)
    const head = x + lean * 0.34 + fall * 0.55
    const top = 1.69 - Math.abs(fall) * 0.36
    const pants = id === 'leather' || id === 'navy' ? 0x777e89 : dark
    const body = x + lean * 0.15 + fall * 0.3
    const angle = -lean * 0.24 - fall * 0.55
    for (const s of [-1, 1]) {
      const stride = s * Math.sin(walk) * 0.36
      add(x + s * 0.135, 0.5, z + stride * 0.41, 0.2, 0.91, 0.26, pants, s * 0.05, stride)
      add(x + s * 0.135, 0.095, z + stride * 0.8 + 0.06, 0.22, 0.15, 0.38, dark)
      const reach = s === 1 ? swing : 0
      add(
        body + s * 0.355 + reach * 0.22,
        1.14 + Math.abs(reach) * 0.25,
        z - stride * 0.26,
        0.16,
        0.66,
        0.23,
        color,
        s * 0.13 + reach * 1.35,
        -stride,
      )
      round(body + s * 0.39 + reach * 0.47, 0.82 + Math.abs(reach) * 0.59, z - stride * 0.5, 0.16, 0.18, 0.18, skin)
    }
    add(body, coat ? 1 : 1.16, z, 0.57, coat ? 1 : 0.65, 0.37, color, angle)
    round(body, 1.38, z, 0.64, 0.31, 0.42, color, angle)
    add(body, 1.18, z + 0.19, 0.027, 0.56, 0.022, cream, angle)
    round(head, top, z, 0.36, 0.44, 0.38, skin, angle)
    round(head, top + 0.11, z - 0.04, 0.4, 0.32, 0.38, id === 'beret' ? cream : dark)
    for (const s of [-1, 1]) add(head + s * 0.072, top + 0.016, z + 0.18, 0.038, 0.03, 0.025, dark)
    if (police) {
      add(body, 0.93, z + 0.19, 0.54, 0.085, 0.042, dark)
      add(body + 0.14, 0.93, z + 0.22, 0.094, 0.12, 0.028, 0xffcc34)
      add(head + 0.18, top, z + 0.04, 0.05, 0.14, 0.08, 0xfff6e1)
      if (id === 'cap') {
        round(head, top + 0.19, z + 0.05, 0.46, 0.18, 0.52, 0x6a513e)
        add(body - 0.28, 1.03, z + 0.28, 0.31, 0.39, 0.06, cream, 0.22)
        for (let j = 0; j < 3; j++) add(body - 0.28, 1 + j * 0.05, z + 0.32, 0.22, 0.018, 0.02, dark, 0.22)
      }
      if (id === 'leather') add(head, top + 0.16, z + 0.14, 0.37, 0.09, 0.08, 0x141521)
      if (lean)
        for (const s of [-1, 1])
          add(head + lean * 0.3, top + 0.46 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, -s * lean * 0.71)
    } else {
      if (id === 'scarf' || id === 'beret')
        round(head, top + 0.17, z, 0.48, 0.26, 0.45, id === 'scarf' ? 0xc82e32 : 0x9b1740)
      if (id === 'scarf') add(head, top - 0.14, z + 0.1, 0.42, 0.12, 0.32, 0xc82e32)
      if (id === 'puffer') for (let j = 0; j < 4; j++) round(body, 1 + j * 0.125, z, 0.68, 0.21, 0.46, color)
      const bx = body + 0.39 + swing * 0.75,
        by = 0.5 + Math.abs(swing) * 0.91
      const bag = id === 'beret' ? 0xffbe35 : 0x69364c
      add(bx, by, z + 0.16, 0.47, 0.45, 0.28, bag, swing)
      for (const s of [-1, 1]) add(bx + s * 0.11, by + 0.23, z + 0.18, 0.045, 0.23, 0.04, bag)
      if (id === 'scarf')
        for (const s of [-1, 0, 1]) {
          add(bx + 0.13 * s, by, z + 0.308, 0.027, 0.44, 0.015, cream)
          add(bx, by + 0.13 * s, z + 0.31, 0.46, 0.026, 0.015, cream)
        }
      if (id === 'puffer') add(body - 0.42, 0.56, z, 0.35, 0.47, 0.28, 0xeeaa35)
    }
  }
  return (z: number, next: number, tick: number) => {
    blocks.mesh.count = curves.mesh.count = cash.mesh.count = 0
    const time = tick / c.hz
    for (let j = 0; j < items.length; j++) {
      const item = items[j],
        dz = item.z - z
      if (dz < -9 || dz > 57) continue
      const { lane, lean, slide, age, open } = pose(item, tick)
      const x = (lane + slide) * c.lane
      if (item.obstacle.kind === 'cash') {
        if (j >= next) {
          const y = 0.86 + 0.13 * Math.sin(time * 4)
          cash.put(x, y, -item.z, 0.97, 0.27, 0.54, map ? 0xffffff : item.obstacle.color, 0, 0.68)
          if (!map) add(x, y, -item.z, 0.16, 0.29, 0.57, cream, 0, 0.68)
        }
        continue
      }
      const side = lane < 0 ? -1 : 1
      const fall = open ? clamp(age / 22) * clamp((c.stun * c.hz - age) / 25) : 0
      person(item.obstacle, x + (side * 4.25 - x) * fall, -item.z, slide * 6, lean, 0, fall * side)
      if (item.helper && age >= -80 && age < 180) {
        const inRoad = clamp((age + 80) / 72) * clamp((110 - age) / 85)
        const sx = (1 - inRoad) * side * 5.25 + inRoad * (x - 1)
        person(item.helper, sx, -item.z + 0.32, time * 8, 0, clamp(1 - Math.abs(age) / 24))
        if (age >= 0 && age < 25)
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4,
              r = 0.51 + age * 0.038
            add(x + Math.cos(a) * r, 1.7 + Math.sin(a) * r, -item.z + 0.45, 0.32, 0.1, 0.1, 0xffdb39, a)
          }
      }
    }
    for (const side of [-1, 1])
      for (let n = 0; n < 4; n++) {
        const along = n * 15 + side * time * 1.08 + side * 4
        const pos = along + 60 * Math.ceil((z - 8 - along) / 60)
        const def = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][(n + side + 1) % 4])
        person(def, side * 5.65, -pos, time * 6 + n, 0)
      }
    blocks.flush()
    curves.flush()
    cash.flush()
  }
}
