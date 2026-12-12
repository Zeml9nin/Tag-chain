import * as T from 'three'
import layout from './layout.json'
import { Mesher, part, uv, type UV } from './kit'
import type { Obstacle } from '../registry'

const F = layout.facades,
  P = layout.props
/** Chunk length in metres; the street repeats every chunk. */
export const chunk = 120
/** Facade plane distance from the street centre. */
const face = 8.6
const fuv = (r: number[]) => uv(r, F.size)
const puv = (r: number[]) => uv(r, P.size)
type Shade = number[]
/** Vertical quad in a plane of constant x, facing +x (nx = 1) or -x. */
function xwall(m: Mesher, x: number, nx: number, z0: number, z1: number, y0: number, y1: number, r: UV, tint = 0xffffff, s?: Shade) {
  const [za, zb] = nx > 0 ? [z1, z0] : [z0, z1]
  m.quad([x, y0, za], [x, y0, zb], [x, y1, zb], [x, y1, za], r, tint, s)
}
/** Vertical quad in a plane of constant z, facing +z (nz = 1) or -z. Needs x0 < x1. */
function zwall(m: Mesher, z: number, nz: number, x0: number, x1: number, y0: number, y1: number, r: UV, tint = 0xffffff) {
  const [xa, xb] = nz > 0 ? [x0, x1] : [x1, x0]
  m.quad([xa, y0, z], [xb, y0, z], [xb, y1, z], [xa, y1, z], r, tint)
}
/** Horizontal quad facing up, uv u along x and v along -z. Shade order: x0z1, x1z1, x1z0, x0z0. */
function flat(m: Mesher, x0: number, x1: number, z0: number, z1: number, y: number, r: UV, tint = 0xffffff, s?: Shade) {
  m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], r, tint, s)
}
/** Horizontal strip facing up with u running along -z (for road lines). */
function strip(m: Mesher, x: number, w: number, z0: number, z1: number, y: number, r: UV) {
  m.quad([x + w / 2, y, z1], [x + w / 2, y, z0], [x - w / 2, y, z0], [x - w / 2, y, z1], r)
}
/** Road (asphalt texture, 4 m tiles) with darker gutters baked into vertex colours. */
export function road() {
  const m = new Mesher()
  const xs = [-5, -4.6, -3.9, 3.9, 4.6, 5],
    ao = [0.5, 0.78, 1, 1, 0.78, 0.5]
  for (let k = 0; k < xs.length - 1; k++) {
    const [a, b] = [xs[k], xs[k + 1]]
    flat(m, a, b, -chunk / 2, chunk / 2, 0, [a / 4, -chunk / 8, b / 4, chunk / 8], 0xffffff, [ao[k], ao[k + 1], ao[k + 1], ao[k]])
  }
  return m.build()
}
/** Sidewalks (granite slab texture, 2.4 m tiles) darkened along the facade foot and the kerb. */
export function sidewalks() {
  const m = new Mesher()
  for (const s of [-1, 1]) {
    const xs = [5.25, 5.55, 7.9, face].map((x) => x * s),
      ao = [0.82, 1, 1, 0.6]
    for (let k = 0; k < 3; k++) {
      const [a, b] = s > 0 ? [xs[k], xs[k + 1]] : [xs[k + 1], xs[k]]
      const [sa, sb] = s > 0 ? [ao[k], ao[k + 1]] : [ao[k + 1], ao[k]]
      flat(m, a, b, -chunk / 2, chunk / 2, 0.15, [a / 2.4, -chunk / 4.8, b / 2.4, chunk / 4.8], 0xffffff, [sa, sb, sb, sa])
    }
  }
  return m.build()
}
const floors = [4, 3, 5, 4, 3, 5, 4, 4, 3, 5]
/** Building fronts: a ground floor, stacked upper floors and a cornice per 12 m building; exposed side walls in brick. */
export function facades() {
  const m = new Mesher()
  const width = 12,
    count = chunk / width
  const brick = fuv(F.brick)
  for (const s of [-1, 1]) {
    const heights = Array.from({ length: count }, (_, i) => 4.5 + floors[(i + (s > 0 ? 4 : 0)) % 10] * 3.75 + 2.25)
    for (let i = 0; i < count; i++) {
      const z0 = -chunk / 2 + i * width,
        z1 = z0 + width
      const [sx, sy] = F.styles[(i * 3 + (s > 0 ? 1 : 0)) % 4]
      const band = (y: number, h: number) => fuv([sx, sy + y, F.width, h])
      const x = s * face
      let y = 0
      xwall(m, x, -s, z0, z1, 0, 4.5, band(F.cornice + F.floor, F.ground), 0xffffff, [0.7, 0.7, 1, 1])
      for (y = 4.5; y < heights[i] - 2.3; y += 3.75) xwall(m, x, -s, z0, z1, y, y + 3.75, band(F.cornice, F.floor))
      xwall(m, x, -s, z0, z1, y, y + 2.25, band(0, F.cornice))
      // Side wall above a lower neighbour (wrapping to the next chunk's first building).
      const next = heights[(i + 1) % count]
      if (next !== heights[i]) {
        const [lo, hi] = [Math.min(next, heights[i]), Math.max(next, heights[i])]
        const nz = heights[i] > next ? 1 : -1
        for (let yy = lo; yy < hi - 0.01; yy += 1)
          for (let xx = 0; xx < 8; xx += 4) {
            const v = Math.min(1, hi - yy)
            const [xa, xb] = [s * (face + xx), s * (face + xx + 4)].sort((a, b) => a - b)
            zwall(m, z1, nz, xa, xb, yy, yy + v, part(brick, 0, 0, 1, v))
          }
      }
    }
  }
  return m.build()
}
const metalTint = 0x3a4640
/** Kerbs, road lines, chestnut trees, lamps and street name plates in one props-atlas geometry. */
export function props() {
  const m = new Mesher()
  const granite = puv(P.granite),
    line = puv(P.line),
    bark = puv(P.bark),
    leaves = puv(P.foliage),
    metal = puv(P.metal),
    grate = puv(P.grate),
    glass = puv(P.glass),
    sign = puv(P.sign)
  for (let z = -chunk / 2; z < chunk / 2; z += 6) {
    for (const x of [-1.2, 1.2]) strip(m, x, 0.12, z, z + 3, 0.008, line)
    for (const x of [-4.75, 4.75]) strip(m, x, 0.15, z, z + 6, 0.008, line)
  }
  for (const s of [-1, 1]) {
    for (let z = -chunk / 2; z < chunk / 2; z += 2) {
      const [a, b] = s > 0 ? [5, 5.25] : [-5.25, -5]
      flat(m, a, b, z, z + 2, 0.15, part(granite, 0, 0.2, 1, 1))
      xwall(m, s * 5, -s, z, z + 2, 0, 0.15, part(granite, 0, 0, 1, 0.3), 0xffffff, [0.7, 0.7, 1, 1])
    }
    for (let k = 0; k < chunk / 12; k++) {
      const z = -chunk / 2 + 6 + k * 12,
        x = s * 7.4
      flat(m, x - 0.6, x + 0.6, z - 0.6, z + 0.6, 0.152, grate)
      m.prism(x, z, 0.15, 3.4, 0.17, 0.11, 7, bark)
      for (let c = 0; c < 3; c++) {
        const a = (c * Math.PI) / 3 + 0.3,
          dx = Math.cos(a) * 1.4,
          dz = Math.sin(a) * 1.4
        m.quad([x - dx, 2.6, z - dz], [x + dx, 2.6, z + dz], [x + dx, 6.2, z + dz], [x - dx, 6.2, z - dz], leaves, 0xffffff, [0.7, 0.7, 1, 1])
      }
    }
    for (let k = 0; k < chunk / 24; k++) {
      const z = -chunk / 2 + 12 + k * 24,
        x = s * 5.55
      m.prism(x, z, 0.15, 0.95, 0.13, 0.1, 8, metal, metalTint)
      m.prism(x, z, 0.95, 6.05, 0.07, 0.05, 8, metal, metalTint)
      m.box(x - s * 0.62, 6.0, z, 1.25, 0.06, 0.06, metal, metalTint)
      m.box(x - s * 1.25, 5.9, z, 0.46, 0.14, 0.26, metal, metalTint)
      const lx = x - s * 1.25
      m.quad([lx - 0.2, 5.82, z - 0.11], [lx + 0.2, 5.82, z - 0.11], [lx + 0.2, 5.82, z + 0.11], [lx - 0.2, 5.82, z + 0.11], glass)
      if (k % 2 === 0) m.box(x + s * 0.5, 2.9, z, 0.92, 0.23, 0.03, metal, 0x22325a, { front: sign, back: sign })
    }
  }
  return m.build()
}
/** Obstacle meshes by rule: jump barriers (pink when special), slide gantries, red block hoardings. */
export function obstacle(o: Obstacle) {
  const m = new Mesher()
  const metal = puv(P.metal)
  if (o.requires === 'J') {
    const panel = puv(o.special ? P.jumpPink : P.jumpOrange)
    m.box(0, 0.5, 0, 2.0, 0.62, 0.05, metal, 0x9aa0a6, { front: panel, back: panel })
    m.box(0, 0.85, 0, 2.06, 0.05, 0.06, metal, 0x8a9096)
    for (const s of [-1, 1]) {
      m.box(s * 1.0, 0.44, 0, 0.06, 0.88, 0.06, metal, 0x8a9096)
      m.box(s * 1.0, 0.03, 0, 0.1, 0.06, 0.62, metal, 0x4d5157)
    }
  } else if (o.requires === 'S') {
    const banner = puv(P.banner)
    m.box(0, 1.63, 0, 2.0, 0.74, 0.04, metal, 0x2a55c0, { front: banner, back: banner })
    m.box(0, 2.06, 0, 2.18, 0.08, 0.1, metal, 0x5a6068)
    for (const s of [-1, 1]) {
      m.box(s * 1.06, 1.05, 0, 0.09, 2.1, 0.09, metal, 0x5a6068)
      m.box(s * 1.06, 0.04, 0, 0.3, 0.08, 0.5, metal, 0x3d4147)
    }
  } else {
    const panel = puv(P.block)
    m.box(0, 1.16, 0, 2.0, 2.22, 0.12, metal, 0xb0b4b8, { front: panel, back: panel })
    for (const s of [-1, 1]) m.box(s * 0.7, 0.12, 0, 0.5, 0.24, 0.7, metal, 0x9a2a22)
  }
  return m.build()
}
/** A coin: a lathed disc with a raised rim, facing the camera. */
export function coin() {
  const profile = [
    [0, 0.035],
    [0.24, 0.035],
    [0.255, 0.05],
    [0.31, 0.05],
    [0.33, 0.03],
    [0.33, -0.03],
    [0.31, -0.05],
    [0.255, -0.05],
    [0.24, -0.035],
    [0, -0.035],
  ].map(([x, y]) => new T.Vector2(x, y))
  return new T.LatheGeometry(profile, 20).rotateX(Math.PI / 2)
}
