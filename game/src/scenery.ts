import * as T from 'three'
import { frame, width } from './path'
import { length, Route } from './routes'
import type { Tier, StreetLook } from './look'
import { Mesher, type UV } from './skins/kit'
type V = [number, number, number]
/** Continuous road ribbon in a local path frame, rebuilt only when the section window changes. */
export function scenery(scene: T.Scene, route: Route, tier: Tier, photo?: StreetLook) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xe5dbc6, photo ? 1.45 : 0.35))
  const max = tier === 'max'
  const group = new T.Group()
  scene.add(group)
  const material = (map?: T.Texture) =>
    new T.MeshBasicMaterial({ map: map ?? null, vertexColors: true, side: T.DoubleSide, toneMapped: false })
  const surface = (map?: T.Texture, normal?: T.Texture) =>
    max && normal
      ? new T.MeshPhongMaterial({
          map,
          normalMap: normal,
          normalScale: new T.Vector2(0.27, 0.27),
          vertexColors: true,
          side: T.DoubleSide,
        })
      : material(map)
  const road = surface(photo?.asphalt, photo?.normal),
    wall = material(photo?.facades),
    paint = material()
  const pavement = surface(photo?.paving, photo?.tiles)
  const specials = new Map<string, T.MeshBasicMaterial>()
  const props = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 450)
  props.frustumCulled = false
  scene.add(props)
  const dummy = new T.Object3D(),
    color = new T.Color()
  let key = ''
  function rebuild(z: number) {
    const center = Math.floor(Math.max(0, z) / length),
      path = frame(route, z)
    // Use the active bend index, not continuous camera motion, as the geometry cache key.
    const signature =
      center +
      ':' +
      route.slots
        .filter((s) => s.turn && Math.abs(z - (s.index + 0.5) * length) < length)
        .map((s) => s.index)
        .join()
    if (key === signature) return
    key = signature
    for (const node of group.children) if (node instanceof T.Mesh) node.geometry.dispose()
    group.clear()
    props.count = 0
    const point = (x: number, y: number, d: number): V => {
      const p = path(x, d)
      return [p.x, y, p.z]
    }
    function box(x: number, y: number, d: number, w: number, h: number, l: number, tint: number) {
      const p = path(x, d)
      dummy.position.set(p.x, y, p.z)
      dummy.rotation.y = p.yaw
      dummy.scale.set(w, h, l)
      dummy.updateMatrix()
      props.setMatrixAt(props.count, dummy.matrix)
      props.setColorAt(props.count++, color.setHex(tint))
    }
    const surfaces = new Map<T.Material, Mesher>()
    function mesh(mat: T.Material) {
      if (!surfaces.has(mat)) surfaces.set(mat, new Mesher())
      return surfaces.get(mat)!
    }
    for (const s of route.slots) {
      const start = s.index * length,
        walk = s.type.id === 'pavement'
      const detail = walk ? 'shops' : s.type.cars ? 'junction' : ''
      if (detail && photo?.detail && !specials.has(detail)) {
        const mat = material()
        specials.set(detail, mat)
        photo
          .detail(detail)
          .then((tex) => {
            mat.map = tex
            mat.needsUpdate = true
          })
          .catch(() => {})
      }
      for (let j = 0; j < length; j += 3) {
        const d = start + j
        const strip = (mat: T.Material, l: number, r: number, y: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
          mesh(mat).quad(point(l, y, d), point(r, y, d), point(r, y, d + 3), point(l, y, d + 3), uv, tint)
        strip(walk ? pavement : road, -4, 4, 0, photo ? 0xffffff : s.type.surface, [0, 0, 2, 1])
        for (const side of [-1, 1]) {
          strip(pavement, side * 4, side * 8.6, 0.01, photo ? 0xe0ded8 : 0xcac6b9)
          strip(paint, side * 3.9, side * 4, 0.025, walk ? 0xe87a42 : 0xffdd82)
          if (j % 6 === 0) {
            const x = (side * width(route, d)) / 2
            strip(paint, x - 0.045, x + 0.045, 0.03, 0xf4eee2)
          }
          if (j % 12 === 0) {
            const h = 14 + ((j / 12 + side + 2) % 3) * 3,
              x = side * 8.5 + side * 0.015
            const u = (j % 24) / 48,
              v = j % 36 === 0 ? 0.125 : 0.5625
            const plane = (layer: T.Material, y: number, top: number, uv: UV, tint: number) =>
              mesh(layer).quad(point(x, y, d), point(x, y, d + 12), point(x, top, d + 12), point(x, top, d), uv, tint)
            const tint = photo ? 0xffffff : [0xf8c389, 0xa6c8c0, 0xcc9b83][(j / 12) % 3]
            for (let y = 4; y < h; y += 4) plane(wall, y, y + 4, [u, v + 0.19, u + 0.5, v + 0.34], tint)
            plane(
              walk && specials.has('shops') ? specials.get('shops')! : wall,
              0,
              4,
              walk && photo ? [0.002, 0.503, 0.248, 0.747] : [u, v, u + 0.5, v + 0.187],
              tint,
            )
            if (!photo) for (let y = 2; y < h; y += 8) box(side * 8.44, y, d + 6, 0.14, 1.6, 9, 0x496782)
            if (j % 24 === 0 || max) {
              box(side * 5.2, 2.4, d, 0.12, 4.8, 0.12, 0x354455)
              box(side * 4.85, 4.8, d, 0.95, 0.15, 0.4, 0xffedb5)
              if (max) box(side * 5.42, 3.8, d, 0.38, 1.35, 0.76, 0x1b819b)
            }
          }
        }
        if (s.type.cars && j % 54 === 12) {
          const atlas = specials.get('junction')
          if (atlas) strip(atlas, -4, 4, 0.055, 0xffffff, [0.005, 0.756, 0.245, 0.994])
          for (let k = -3; k <= 3; k++) strip(paint, k - 0.3, k + 0.3, 0.064, 0xffffff)
        }
        if (s.type.id === 'courtyard' && j % 36 === 0) {
          box(2.2, 0.6, d + 6, 1.8, 1.2, 4.2, 0x444444)
          box(-1.8, 0.4, d + 12, 0.8, 0.8, 2.4, 0x8b7355)
        }
        if (s.type.id === 'park' && j % 24 === 0) {
          box(3.5, 1.2, d + 4, 0.3, 2.4, 0.3, 0x3a5a2a)
          box(-2.8, 0.4, d + 8, 1.2, 0.8, 0.6, 0x6b5344)
        }
        if (s.type.id === 'underpass' && j % 18 === 0) {
          box(0, 0.1, d + 3, 3.6, 0.2, 6, 0x222222)
          box(1.5, 1.8, d + 6, 0.2, 3.6, 0.2, 0x444444)
          box(-1.5, 1.8, d + 6, 0.2, 3.6, 0.2, 0x444444)
        }
      }
    }
    for (const [mat, m] of surfaces) group.add(new T.Mesh(m.build(), mat))
    props.instanceMatrix.needsUpdate = true
    if (props.instanceColor) props.instanceColor.needsUpdate = true
  }
  return {
    rebuild,
    dispose() {
      for (const mat of [road, wall, paint, pavement, ...specials.values()]) {
        mat.dispose()
        mat.map?.dispose()
      }
    },
  }
}
