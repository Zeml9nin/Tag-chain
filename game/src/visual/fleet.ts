import * as T from 'three'
import { Registry } from '../registry'
import { sample } from '../routes'
import { footprint, sedan, underShadow, van, vanDoor, vanDoorPanel, vehicleMaterial, type Vehicle } from './vehicles'
import type { streetTiles } from './tiles'

type Profile = {
  id: string
  class: string
  length: number
  width: number
  height: number
  wheelbase: number
  profile: [number, number]
  paints: number[]
}
/** Painted dimensions in the game's compressed road scale. Profile extends roof and rear glass. */
export const cars = new Registry<Profile>()
cars.register({
  id: 'hatch',
  class: 'compact',
  length: 2.22,
  width: 1.32,
  height: 1.26,
  wheelbase: 1.35,
  profile: [0.54, 0.26],
  paints: [0xb6c932, 0xeeeae0, 0x41444a, 0xb44d38],
})
cars.register({
  id: 'sedan',
  class: 'saloon',
  length: 2.52,
  width: 1.38,
  height: 1.1,
  wheelbase: 1.54,
  profile: [0, 0],
  paints: [0xaab5c2, 0xe7e2d9, 0x31343b, 0x8e3934],
})
cars.register({
  id: 'estate',
  class: 'wagon',
  length: 2.52,
  width: 1.4,
  height: 1.18,
  wheelbase: 1.54,
  profile: [0.81, 0.29],
  paints: [0x183f38, 0xece9df, 0x43464d, 0x973827],
})
cars.register({
  id: 'suv',
  class: 'utility',
  length: 2.43,
  width: 1.42,
  height: 1.45,
  wheelbase: 1.48,
  profile: [0.69, 0.25],
  paints: [0x18202a, 0xeeeae4, 0x494a48, 0x9e422d],
})
const types = cars.all()
/** Stable choice independent of frame time and visibility. */
export function carType(seed: number, key: number) {
  return types[Math.floor(sample(seed, key, 711) * types.length)]
}
/** Independent paint roll. */
export function scheme(seed: number, key: number, type: Profile) {
  return type.paints[Math.floor(sample(seed, key, 712) * type.paints.length)]
}
type Photo = 'medium' | 'max'
type Point = { x: number; z: number; yaw: number }
/** Measure both layers once, including roof deformation and protruding mirrors.
 * Leave a millimetre for instance matrix rounding at the lane boundary. */
export function size(type: Profile, layers: T.BufferGeometry[]) {
  let width = 0, length = 0
  for (const layer of layers) {
    const pos = layer.getAttribute('position'), parts = layer.getAttribute('cell')
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      const roof = parts.getX(i) === 8 ? T.MathUtils.smoothstep(z, 0.45, 1.05) : 0
      const high = T.MathUtils.smoothstep(pos.getY(i), 0.94, 1.36)
      const rear = z + roof * T.MathUtils.lerp(type.profile[1], type.profile[0], high)
      width = Math.max(width, 2 * Math.abs(pos.getX(i)))
      length = Math.max(length, 2 * Math.abs(rear))
    }
  }
  return new T.Vector3((type.width - 0.002) / width, type.height / 1.39,
    Math.min((type.length - 0.002) / length, type.wheelbase / 2.69))
}
/** Move only the roof above its belt line, keeping panel seams in undeformed coordinates. */
function finish(m: T.MeshStandardMaterial) {
  const prior = m.onBeforeCompile
  m.customProgramCacheKey = (() => {
    const key = m.customProgramCacheKey()
    return () => key + '-traffic'
  })()
  m.onBeforeCompile = (s, r) => {
    prior.call(m, s, r)
    s.vertexShader =
      'attribute vec3 carPaint;\nattribute vec3 drive;\n' +
      s.vertexShader.replace('* vmSpin;', '* drive.x;').replace(
        '#include <project_vertex>',
        `
        if(cell.x==1. || cell.x==8.) vColor.rgb *= carPaint;
        if(cell.x==8.) {
          float rear=smoothstep(.45,1.05,position.z);
          transformed.z+=rear*mix(drive.z,drive.y,smoothstep(.94,1.36,position.y));
        }
        #include <project_vertex>`,
      )
  }
}
/** Fixed batches for a vehicle family. All car profiles share the same body draw. */
export function batch(shape: Vehicle, tier: Photo, truck: boolean, texture: T.Texture) {
  const group = new T.Group()
  const capacity = truck ? 1 : 16
  const look = shape.look!
  const paint = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  const drive = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  const meshes: T.InstancedMesh[] = []
  const color = new T.Color()
  const material = vehicleMaterial(look, tier)
  function layer(g: T.BufferGeometry, m: T.MeshStandardMaterial) {
    finish(m)
    g.setAttribute('carPaint', paint)
    g.setAttribute('drive', drive)
    return add(g, m)
  }
  function add(g: T.BufferGeometry, m: T.Material) {
    const mesh = new T.InstancedMesh(g, m, capacity)
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
    meshes.push(mesh)
    return mesh
  }
  const main = layer(shape.build(), material)
  if (shape.glass) layer(shape.glass.build(), vehicleMaterial(look, tier, true))
  const scales = new Map<Profile, T.Vector3>()
  if (!truck) {
    const layers = meshes.map(mesh => mesh.geometry)
    for (const type of types) scales.set(type, size(type, layers))
  }
  const shadow = underShadow(texture, truck ? 6.2 : 5.3, truck ? 2.9 : 2.5)
  add(shadow.geometry, shadow.material).renderOrder = 1
  const door = truck ? add(vanDoorPanel(true).build(), material) : undefined
  if (door) {
    door.geometry.setAttribute('carPaint', paint)
    door.geometry.setAttribute('drive', drive)
  }
  const part = new T.Object3D()
  const move = new T.Matrix4()
  function begin() {
    for (let i = 0; i < meshes.length; i++) meshes[i].count = 0
  }
  function put(at: Point, y: number, yaw: number, travel: number, type: Profile, tint: number, side = 1, open = 0) {
    const i = main.count
    if (i >= capacity) return
    if (truck) {
      // Mirror the whole group so the sliding panel always faces the approaching player.
      group.scale.x = side
      part.scale.set(0.83, 1, 0.98)
    } else part.scale.copy(scales.get(type)!)
    part.position.set(at.x * side, y, at.z)
    part.rotation.y = (at.yaw + yaw) * side
    part.updateMatrix()
    color.setHex(tint)
    paint.setXYZ(i, color.r, color.g, color.b)
    drive.setXYZ(i, travel / (look.wheel.y * part.scale.z), truck ? 0 : type.profile[0], truck ? 0 : type.profile[1])
    for (let j = 0; j < meshes.length; j++) {
      const mesh = meshes[j]
      if (mesh === door) move.makeTranslation(vanDoor.out * Math.min(1, open * 4), 0, vanDoor.slide * open)
      else if (mesh.material === shadow.material) move.makeTranslation(0, shadow.position.y, 0)
      else move.identity()
      mesh.setMatrixAt(i, move.premultiply(part.matrix))
      mesh.count = i + 1
    }
  }
  function end() {
    if (!main.count) return
    paint.needsUpdate = drive.needsUpdate = true
    for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true
  }
  return { group, begin, put, end }
}
/** Build off camera. The scene owns the batches and releases them with the rest of the cast. */
export function fleet(tier: Photo, tiles: ReturnType<typeof streetTiles>, renderer: T.WebGLRenderer) {
  function family(shape: Vehicle, truck: boolean) {
    const map = truck ? footprint(shape.look!, 6.2, 2.9, 5.15, 2) : footprint(shape.look!, 5.3, 2.5, 4.4, 1.78)
    renderer.initTexture(map)
    const b = batch(shape, tier, truck, map)
    b.group.traverse((node) => {
      node.layers.set(1)
      if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial)
        tiles.attach(node.material, 'actor')
    })
    return b
  }
  const detail = tier === 'max' ? 2 : 1
  const auto = family(sedan(true, 0xffffff, detail), false)
  const truck = family(van(true, detail), true)
  return {
    auto,
    truck,
    begin() {
      auto.begin()
      truck.begin()
    },
    car(at: Point, y: number, yaw: number, travel: number, seed: number, key: number) {
      const type = carType(seed, key)
      auto.put(at, y, yaw, travel, type, scheme(seed, key, type))
    },
    van(at: Point, y: number, side: number, open: number, x: number) {
      truck.put(at, y, (side * Math.PI) / 2, 40 - Math.abs(x), types[0], 0xffffff, -side, open)
    },
    end() {
      auto.end()
      truck.end()
    },
  }
}
