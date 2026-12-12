import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import layout from './layout.json'
import { config } from '../config'
import { part, texture, uv, type UV } from './kit'
import { pose } from './poses'
import type { CharacterLook, Design, Model, Pose } from '../look'

const L = layout.people
type Key = Exclude<keyof typeof L, 'size'>
const reg = (k: Key) => uv(L[k], L.size)
/** Appearance switches of one role's photo look. */
interface Spec {
  atlas: string
  /** Clothes painted neutral and coloured by the character definition (cosmetic tints apply either way). */
  neutral: boolean
  hood: boolean
  patch: boolean
  boots: boolean
}
/** Map a geometry's 0..1 uvs into an atlas rectangle (clamped, so pole vertices stay inside). */
function into(g: T.BufferGeometry, r: UV) {
  const a = g.getAttribute('uv')
  for (let i = 0; i < a.count; i++) {
    const u = Math.min(1, Math.max(0, a.getX(i))),
      v = Math.min(1, Math.max(0, a.getY(i)))
    a.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]))
  }
  return g
}
function capsule(radius: number, length: number, r: UV, sx = 1, sz = 1) {
  return into(new T.CapsuleGeometry(radius, length, 4, 12), r).scale(sx, 1, sz)
}
function merge(parts: T.BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  parts.forEach((p) => p.dispose())
  return g
}
let blob: T.Texture | undefined
/** Soft round contact shadow, drawn once in code. */
function shadowTexture() {
  if (blob) return blob
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  r.addColorStop(0, 'rgba(0,0,0,0.6)')
  r.addColorStop(0.55, 'rgba(0,0,0,0.3)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  blob = new T.CanvasTexture(c)
  return blob
}
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
/** Build one character: rigid textured segments on a pivot hierarchy, animated in code. */
function build(parent: T.Object3D, design: Design, spec: Spec, map: T.Texture): Model {
  const { character: c, equipment } = design
  const tint = (slot: string) => equipment.find((i) => i.slot === slot)?.tint
  const make = (color: number, roughness = 0.9, side: T.Side = T.FrontSide) =>
    new T.MeshStandardMaterial({ map, color, roughness, side })
  const skin = make(0xffffff, 0.6),
    outfit = make(tint('outfit') ?? (spec.neutral ? c.jacket : 0xffffff)),
    pants = make(spec.neutral ? c.pants : 0xffffff),
    cap = make(tint('cap') ?? (spec.neutral ? c.hat : 0xffffff), 0.9, T.DoubleSide),
    shoes = make(tint('shoes') ?? 0xffffff, 0.7)
  const root = group(parent)
  const body = group(root, 0, 0.94)
  const add = (g: T.BufferGeometry, m: T.Material, at: T.Object3D) => at.add(new T.Mesh(g, m))
  add(capsule(0.15, 0.1, reg('pelvis'), 1.15, 0.78).translate(0, 0.02, 0), pants, body)
  const torso = group(body, 0, 0.04)
  const chest = [capsule(0.19, 0.3, reg('torso'), 1.12, 0.7).translate(0, 0.31, 0)]
  if (spec.hood) chest.push(into(new T.SphereGeometry(0.16, 14, 10), reg('hood')).scale(1.1, 0.7, 0.6).translate(0, 0.58, 0.12))
  add(merge(chest), outfit, torso)
  const head = group(torso, 0, 0.62)
  add(
    merge([
      capsule(0.052, 0.06, reg('skin')).translate(0, 0.03, 0),
      into(new T.SphereGeometry(0.112, 20, 14), reg('head')).scale(1, 1.13, 1.06).translate(0, 0.15, -0.005),
    ]),
    skin,
    head,
  )
  const crown = into(new T.SphereGeometry(0.122, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), reg('cap'))
  crown.scale(1.02, spec.boots ? 0.62 : 0.8, 1.06).translate(0, 0.18, 0)
  const brim = into(new T.CircleGeometry(0.1, 14, 0, Math.PI), reg('brim')).rotateX(-Math.PI / 2 + 0.12)
  add(merge([crown, brim.scale(1.15, 1, 0.95).translate(0, 0.185, -0.095)]), cap, head)
  const sleeve = reg('sleeve'),
    leg = reg('pants')
  const arms = [-1, 1].map((s) => {
    const shoulder = group(torso, s * 0.245, 0.55)
    const upper = [capsule(0.058, 0.17, part(sleeve, 0, 0.5, 1, 1)).translate(0, -0.13, 0)]
    if (spec.patch) upper.push(into(new T.PlaneGeometry(0.065, 0.065), reg('patch')).rotateY((s * Math.PI) / 2).translate(s * 0.061, -0.08, 0))
    add(merge(upper), outfit, shoulder)
    const elbow = group(shoulder, 0, -0.28)
    add(capsule(0.05, 0.17, part(sleeve, 0, 0, 1, 0.5)).translate(0, -0.12, 0), outfit, elbow)
    add(into(new T.SphereGeometry(0.048, 10, 8), reg('skin')).scale(0.8, 1.15, 0.6).translate(0, -0.28, 0), skin, elbow)
    return { shoulder, elbow }
  })
  const legs = [-1, 1].map((s) => {
    const hip = group(body, s * 0.1, 0)
    add(capsule(0.082, 0.28, part(leg, 0, 0.5, 1, 1)).translate(0, -0.22, 0), pants, hip)
    const knee = group(hip, 0, -0.45)
    add(capsule(0.062, 0.3, part(leg, 0, 0, 1, 0.5)).translate(0, -0.2, 0), pants, knee)
    const ankle = group(knee, 0, -0.44)
    const foot = [capsule(0.054, 0.16, reg('shoe'), 1, spec.boots ? 0.95 : 0.85).rotateX(Math.PI / 2).translate(0, 0.0, -0.05)]
    if (spec.boots) foot.push(capsule(0.064, 0.08, reg('shoe')).translate(0, 0.08, 0))
    add(merge(foot), shoes, ankle)
    return { hip, knee, ankle }
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, color: 0x1c2230 }),
  )
  shadow.position.y = 0.012
  shadow.renderOrder = 1
  root.add(shadow)
  const rig = { body, torso, head, arms, legs }
  function animate(p: Pose, phase: number, t: number) {
    pose(rig, p, phase, t)
    const lift = Math.max(0, body.position.y - 0.94)
    shadow.scale.setScalar(0.85 / (1 + lift * 0.5))
    ;(shadow.material as T.MeshBasicMaterial).opacity = 1 / (1 + lift)
  }
  function update(a: Parameters<Model['update']>[0], phase: number, blend: number, result?: string | null) {
    root.position.x += (a.lane * config.lane - root.position.x) * blend
    root.position.z = -a.z
    const slot = result === c.id ? 'dance' : 'reaction'
    const fallback = equipment.find((i) => i.slot === slot)?.animation ?? (slot === 'dance' ? 'win-dance' : 'flee-react')
    animate(result ? fallback : a.move === 'J' ? 'jump' : a.move === 'S' ? 'slide' : 'run', phase, 1 - a.remaining / config.moveTicks)
    body.rotation.z = a.hit ? 0.16 * Math.sin(a.hit) : 0
  }
  const slots = { head, torso, feet: legs.map((l) => l.hip), fx: group(body) }
  return { root, slots, animate, update }
}
async function look(spec: Spec): Promise<CharacterLook> {
  const map = await texture(spec.atlas)
  map.anisotropy = 2
  return { build: (parent, design) => build(parent, design, spec, map), dispose: () => map.dispose() }
}
/** Runner photo look: hoodie, jeans, cap and trainers. */
export const runner = () => look({ atlas: 'runner', neutral: true, hood: true, patch: false, boots: false })
/** Chaser photo look: stylised pixel-pattern uniform, patrol cap, boots and the small sleeve patch. */
export const chaser = () => look({ atlas: 'chaser', neutral: false, hood: false, patch: true, boots: true })
