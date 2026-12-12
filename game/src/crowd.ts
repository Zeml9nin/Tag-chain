import * as T from 'three'
import { content } from './content'
import { config as c } from './config'
import { pose, type Item } from './world'
import type { Obstacle } from './registry'

/**
 * Cells of the `cast` atlas (4x4, see tools/make-cast.mjs) and their texture density in tiles per metre
 * (0 = the whole cell once per face). Neutral fabric cells are tinted per instance.
 */
const cells = {
  plain: 0, jersey: 3, leather: 2.5, twill: 3,
  ripstop: 3, quilted: 2.2, puffer: 2.4, headscarf: 2.5,
  tote: 3, net: 0, wool: 3, denim: 4,
  hair: 4, tweed: 5, newspaper: 0, check: 3.5,
}
type Cell = keyof typeof cells
const names = Object.keys(cells) as Cell[]

/** Atlas lookup per instance: cell corner, cell size and density, with tiling and mip selection in the shader. */
function atlasMaterial(map: T.Texture | undefined, box: boolean) {
  const material = new T.MeshLambertMaterial({ map: map ?? null })
  if (!map) return material
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 cell;\nvarying vec4 vCell;\nvarying vec2 vPlanar;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vCell = cell;
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        ${
          box
            ? `vec3 lp = (position + 0.5) * sc;
        vec3 an = abs(normal);
        vPlanar = an.x > 0.5 ? lp.zy : an.y > 0.5 ? lp.xz : lp.xy;`
            : 'vPlanar = uv * vec2(3.1416 * sc.x, 1.5708 * sc.y);'
        }`,
      )
    shader.fragmentShader =
      'varying vec4 vCell;\nvarying vec2 vPlanar;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `float inset = 1.5 / 512.0;
        float span = vCell.z - 2.0 * inset;
        vec2 q = vCell.w > 0.0 ? vPlanar * vCell.w : vMapUv;
        vec2 f = vCell.w > 0.0 ? fract(q) : clamp(q, 0.0, 1.0);
        vec4 sampledDiffuseColor = textureGrad(map, vCell.xy + inset + f * span, dFdx(q) * span, dFdy(q) * span);
        diffuseColor *= sampledDiffuseColor;`,
      )
  }
  return material
}
function batch(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const cellAttr = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  geometry.setAttribute('cell', cellAttr)
  const part = new T.Object3D(),
    tint = new T.Color()
  return {
    mesh,
    put(x: number, y: number, z: number, w: number, h: number, d: number, color: number, cell: Cell = 'plain', roll = 0, pitch = 0) {
      if (mesh.count >= capacity) return
      part.position.set(x, y, z)
      part.scale.set(w, h, d)
      part.rotation.set(pitch, 0, roll)
      part.updateMatrix()
      const i = names.indexOf(cell)
      cellAttr.setXYZW(mesh.count, (i % 4) * 0.25, 0.75 - Math.floor(i / 4) * 0.25, 0.25, cells[cell])
      mesh.setMatrixAt(mesh.count, part.matrix)
      mesh.setColorAt(mesh.count++, tint.setHex(color))
    },
    flush() {
      mesh.instanceMatrix.needsUpdate = true
      cellAttr.needsUpdate = true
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

/** Clothing taken from the owner's reference sheets (colours measured on the back views, lifted for the grey fabric cells). */
interface Look {
  legs: [number, Cell]
  legW: number
  shoes: [number, Cell]
  coat: [number, Cell]
  /** Coat hem height; long coats get a flared lower part. */
  hem: number
  /** Garment seen in the open front of the coat. */
  inner?: [number, Cell]
  skirt?: [number, Cell]
  hair: number
  collar: number
}
const looks: Record<string, Look> = {
  // ref-police-a: black leather jacket open over a grey zip hoodie, grey tracksuit trousers, white trainers.
  leather: { legs: [0xa1a5ae, 'jersey'], legW: 0.2, shoes: [0xf0f0f2, 'leather'], coat: [0x3a3e46, 'leather'], hem: 0.86, inner: [0x9da2ab, 'jersey'], hair: 0x4a3a30, collar: 0.1 },
  // ref-police-b: beige knee-length coat over a navy jumper, dark trousers, brown boots, tweed flat cap, newspaper.
  cap: { legs: [0x3c3d4a, 'denim'], legW: 0.2, shoes: [0x5e4034, 'leather'], coat: [0xccb7a0, 'twill'], hem: 0.5, inner: [0x2e3342, 'jersey'], hair: 0x3d2e28, collar: 0.1 },
  // ref-police-navy: navy soft-shell jacket with a high collar, black belt, charcoal cargo trousers, black boots.
  navy: { legs: [0x46424a, 'twill'], legW: 0.2, shoes: [0x323135, 'leather'], coat: [0x2a3548, 'ripstop'], hem: 0.84, hair: 0x4a3a30, collar: 0.17 },
  // ref-granny-a: long dark green quilted coat, floral skirt edge, black tights, floral headscarf, checked tote.
  scarf: { legs: [0x2a2426, 'jersey'], legW: 0.15, shoes: [0x2e2e30, 'leather'], coat: [0x445a5a, 'quilted'], hem: 0.44, skirt: [0x8a7078, 'headscarf'], hair: 0xd8d4d0, collar: 0.1 },
  // ref-granny-b: brown wool coat over a grey cardigan, dark check skirt, maroon beret, glasses, string bag.
  beret: { legs: [0x302220, 'jersey'], legW: 0.15, shoes: [0x2a2626, 'leather'], coat: [0x84604e, 'wool'], hem: 0.46, inner: [0xa8a8ac, 'jersey'], skirt: [0xffffff, 'check'], hair: 0xc8c4c0, collar: 0.1 },
  // ref-woman-a: beige belted trench, blue jeans, brown Chelsea boots, brown ponytail, brown leather handbag.
  trench: { legs: [0x4a6e96, 'denim'], legW: 0.17, shoes: [0x5e3a2e, 'leather'], coat: [0xdcc6a8, 'twill'], hem: 0.56, inner: [0xcfc2b4, 'jersey'], hair: 0x5a3a28, collar: 0.1 },
  // ref-woman-b: red puffer jacket, dark trousers, white trainers, short brown hair, two shopping bags.
  puffer: { legs: [0x3a3a48, 'denim'], legW: 0.17, shoes: [0xececf0, 'leather'], coat: [0xd23a4a, 'puffer'], hem: 0.84, hair: 0x4e3626, collar: 0.13 },
}

/** Batches and the person builder shared by the run and the cast preview (tools/cast.html). */
export function people(scene: T.Scene, photo: boolean, map?: T.Texture, cast?: T.Texture) {
  const atlas = photo ? cast : undefined
  const blocks = batch(scene, new T.BoxGeometry(), atlasMaterial(atlas, true), 1400)
  const curves = photo ? batch(scene, new T.SphereGeometry(0.5, 10, 7), atlasMaterial(atlas, false), 420) : blocks
  const money = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 8)
  const add = blocks.put,
    round = curves.put
  const skin = 0xf0b996,
    dark = 0x222536
  /**
   * One person facing +z (f = 1) or -z (f = -1). Walk is the stride phase, lean the officer's warning,
   * swing 0..1 the bag swing of a helper, fall the knock-down.
   */
  function person(def: Obstacle, x: number, z: number, walk: number, lean: number, swing = 0, fall = 0, f = 1) {
    const { id } = def
    const look = looks[id]
    const police = def.kind === 'officer'
    const head = x + lean * 0.34 + fall * 0.55
    const top = 1.69 - Math.abs(fall) * 0.36
    const body = x + lean * 0.15 + fall * 0.3
    const angle = -lean * 0.24 - fall * 0.55
    const [coat, coatCell] = look.coat
    const at = (dz: number) => z + f * dz
    // Legs and shoes.
    for (const s of [-1, 1]) {
      const stride = s * Math.sin(walk) * 0.36
      add(x + s * 0.12, 0.5, at(stride * 0.41), look.legW, 0.91, look.legW * 1.25, look.legs[0], look.legs[1], s * 0.04, f * stride)
      add(x + s * 0.12, 0.08, at(stride * 0.8 + 0.06), look.legW + 0.03, 0.15, 0.34, look.shoes[0], look.shoes[1])
    }
    // Coat or jacket from the hem to the shoulders; long coats flare below the waist.
    const long = look.hem < 0.7
    const bodyTop = 1.5 - Math.abs(fall) * 0.3
    add(body, (look.hem + bodyTop) / 2, z, 0.58, bodyTop - look.hem, 0.38, coat, coatCell, angle)
    if (long) add(body, (look.hem + 0.92) / 2, z, 0.64, 0.92 - look.hem, 0.43, coat, coatCell, angle)
    if (look.skirt) add(body, look.hem - 0.05, z, 0.56, 0.12, 0.36, look.skirt[0], look.skirt[1])
    round(body, 1.38, z, 0.64, 0.31, 0.42, coat, coatCell, angle)
    add(head, top - 0.21, z, 0.3, look.collar, 0.3, coat, coatCell, angle)
    if (look.inner) add(body, 1.15, at(0.19), 0.2, 0.6, 0.02, look.inner[0], look.inner[1], angle)
    // Head, hair and face.
    round(head, top, z, 0.34, 0.42, 0.36, skin, 'plain', angle)
    round(head, top + 0.1, at(-0.04), 0.38, 0.32, 0.38, look.hair, 'hair')
    for (const s of [-1, 1]) add(head + s * 0.07, top + 0.016, at(0.17), 0.036, 0.03, 0.025, dark)
    // Left arm (and, for officers, the right one) swings with the stride.
    const arm = (s: number) => {
      const stride = s * Math.sin(walk) * 0.36
      add(body + s * 0.355, 1.14, at(-stride * 0.26), 0.16, 0.66, 0.2, coat, coatCell, s * 0.13, -f * stride)
      round(body + s * 0.39, 0.82, at(-stride * 0.5), 0.15, 0.17, 0.17, skin)
    }
    arm(-1)
    if (police) {
      arm(1)
      add(body, 0.92, at(0.19), 0.54, 0.08, 0.04, 0x1c1c22)
      add(body + 0.14, 0.92, at(0.215), 0.09, 0.11, 0.02, 0xc9ccd2)
      add(head + 0.17, top - 0.02, at(0.02), 0.03, 0.13, 0.03, 0xf2f2ee)
      if (id === 'leather') {
        add(head, top + 0.2, at(0.08), 0.32, 0.05, 0.12, 0x141521)
        add(body + 0.035, 1.15, at(0.195), 0.012, 0.56, 0.01, 0x9a9ea6)
      }
      if (id === 'cap') {
        round(head, top + 0.17, at(0.02), 0.44, 0.16, 0.48, 0x6a645c, 'tweed')
        add(head, top + 0.13, at(0.21), 0.34, 0.03, 0.14, 0x5e5850, 'tweed', 0, 0.2 * f)
        add(body - 0.3, 1.12, z, 0.1, 0.34, 0.3, 0xffffff, 'newspaper')
      }
      if (id === 'navy') {
        add(x + 0.2, 0.56, z, 0.06, 0.18, 0.16, 0x3a373e, 'twill')
        add(x - 0.2, 0.56, z, 0.06, 0.18, 0.16, 0x3a373e, 'twill')
        add(body, 0.9, z, 0.6, 0.07, 0.4, 0x1c1c22)
        add(body, 1.15, at(0.2), 0.014, 0.56, 0.01, 0x10131c)
      }
      if (lean)
        for (const s of [-1, 1])
          add(head + lean * 0.3, top + 0.46 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, 'plain', -s * lean * 0.71)
      return
    }
    // Pedestrian details seen from the back and in the orbit.
    if (id === 'scarf') {
      round(head, top + 0.06, at(-0.09), 0.44, 0.44, 0.42, 0xffffff, 'headscarf')
      add(head, top - 0.21, at(0.14), 0.14, 0.1, 0.08, 0xffffff, 'headscarf', 0.4)
      add(head, top - 0.27, at(-0.17), 0.34, 0.3, 0.04, 0xffffff, 'headscarf', 0, -0.25 * f)
      round(head, top + 0.06, at(0.13), 0.24, 0.07, 0.06, look.hair, 'hair')
    }
    if (id === 'beret') {
      round(head, top + 0.2, at(-0.02), 0.48, 0.15, 0.48, 0x8a4c5e, 'wool', 0.16)
      for (const s of [-1, 1]) add(head + s * 0.075, top + 0.016, at(0.185), 0.09, 0.06, 0.01, 0x3a2a2a)
      add(body - 0.38, 0.98, z, 0.14, 0.26, 0.3, 0x3c3030, 'leather')
      add(body - 0.3, 1.25, z, 0.03, 0.5, 0.03, 0x2c2222, 'plain', 0.2)
    }
    if (id === 'trench') {
      add(body, 1.06, z, 0.62, 0.07, 0.42, 0xc6af90, 'twill', angle)
      add(body, 1.36, at(-0.2), 0.56, 0.2, 0.03, coat, coatCell, angle)
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) add(body + s * 0.1, 1.28 - j * 0.16, at(0.195), 0.035, 0.035, 0.01, 0x4a3628)
      round(head, top - 0.18, at(-0.2), 0.12, 0.34, 0.1, look.hair, 'hair')
    }
    if (id === 'puffer') round(head, top + 0.03, at(-0.05), 0.42, 0.4, 0.42, look.hair, 'hair')
    // The right arm carries the bag. Swing lifts it in an arc from the shoulder, out to head height.
    const theta = swing > 0 ? 2.2 * Math.pow(swing, 0.7) : 0.12 * Math.sin(walk)
    const px = body + 0.36,
      py = 1.36 - Math.abs(fall) * 0.3
    const dx = Math.sin(theta),
      dy = -Math.cos(theta)
    add(px + dx * 0.33, py + dy * 0.33, z, 0.15, 0.66, 0.2, coat, coatCell, theta)
    const hx = px + dx * 0.68,
      hy = py + dy * 0.68
    round(hx, hy, z, 0.15, 0.17, 0.17, skin)
    const lag = theta * 1.15
    const ox = Math.sin(lag),
      oy = -Math.cos(lag)
    const bag = (bx: number, color: number, cell: Cell, w: number, h: number, d: number) => {
      const cx = hx + ox * (0.12 + h / 2) + bx,
        cy = hy + oy * (0.12 + h / 2)
      add(cx, cy, z, w, h, d, color, cell, lag)
      for (const s of [-1, 1]) add(hx + ox * 0.07 + bx + s * w * 0.2 * Math.cos(lag), hy + oy * 0.07 + s * w * 0.2 * Math.sin(lag), z, 0.025, 0.16, 0.025, color === 0xffffff ? 0x2c4f9e : color, 'plain', lag)
      return [cx, cy]
    }
    if (id === 'scarf') bag(0, 0xffffff, 'tote', 0.52, 0.5, 0.26)
    if (id === 'beret') bag(0, 0xffffff, 'net', 0.4, 0.46, 0.3)
    if (id === 'trench') bag(0, 0x6e3e2e, 'leather', 0.42, 0.34, 0.2)
    if (id === 'puffer') {
      const [cx, cy] = bag(0.02, 0x3f7a72, 'twill', 0.4, 0.42, 0.18)
      add(cx + 0.08, cy - oy * 0.3, z + 0.05, 0.08, 0.34, 0.08, 0xd59a52, 'plain', lag + 0.25)
      round(cx - 0.08, cy - oy * 0.24, z, 0.18, 0.12, 0.14, 0x4f8a3a)
      bag(-0.06, 0x47526e, 'twill', 0.34, 0.4, 0.16)
    }
  }
  return {
    person,
    add,
    money,
    begin() {
      blocks.mesh.count = curves.mesh.count = money.mesh.count = 0
    },
    end() {
      blocks.flush()
      curves.flush()
      money.flush()
    },
  }
}
/** One shared animated cast for both street looks, batched by material: three draw calls for everyone. */
export function crowd(scene: T.Scene, items: Item[], photo: boolean, map?: T.Texture, cast?: T.Texture) {
  const { person, add, money, begin, end } = people(scene, photo, map, cast)
  const cream = 0xffecd4
  return (z: number, next: number, tick: number) => {
    begin()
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
          money.put(x, y, -item.z, 0.97, 0.27, 0.54, map ? 0xffffff : item.obstacle.color, 'plain', 0, 0.68)
          if (!map) add(x, y, -item.z, 0.16, 0.29, 0.57, cream, 'plain', 0, 0.68)
        }
        continue
      }
      const side = lane < 0 ? -1 : 1
      const fall = open ? clamp(age / 22) * clamp((c.stun * c.hz - age) / 25) : 0
      person(item.obstacle, x + (side * 4.25 - x) * fall, -item.z, slide * 6, lean, 0, fall * side)
      if (item.helper && age >= -80 && age < 180) {
        const inRoad = clamp((age + 80) / 72) * clamp((110 - age) / 85)
        const sx = (1 - inRoad) * side * 5.25 + inRoad * (x - 1)
        // Wind up, swing through the strike, hold the bag up for 0.75 s so it reads from afar, then lower it.
        const swing = age < 0 ? clamp(1 + age / 30) : clamp(1 - (age - 45) / 30)
        person(item.helper, sx, -item.z + 0.32, inRoad > 0.95 ? 0 : time * 8, 0, swing)
        if (age >= 0 && age < 25)
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4,
              r = 0.51 + age * 0.038
            add(x + Math.cos(a) * r, 1.7 + Math.sin(a) * r, -item.z + 0.45, 0.32, 0.1, 0.1, 0xffdb39, 'plain', a)
          }
      }
    }
    // Walkers on both pavements: the right side walks away from the camera (backs visible), the left towards it.
    for (const side of [-1, 1])
      for (let n = 0; n < 4; n++) {
        const along = n * 15 + side * time * 1.08 + side * 4
        const pos = along + 60 * Math.ceil((z - 8 - along) / 60)
        const def = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][(n + side + 1) % 4])
        person(def, side * 5.65, -pos, time * 6 + n, 0, 0, 0, -side)
      }
    end()
  }
}
