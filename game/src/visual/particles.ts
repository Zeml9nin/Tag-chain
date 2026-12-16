import * as T from 'three'
import type { Tier } from '../look'

/**
 * Small render-side particles in one instanced draw: dust on a hit, sparks on a catch (max; medium gets dust), a
 * short trail while an actor dashes, a burst when a wallet grows. Driven by state changes seen by the view, never by
 * the simulation; variation comes from a hash of the tick and index (no random numbers), so captures repeat.
 * Camera-facing quads with a soft round falloff in the fragment shader: no texture, no depth writes.
 */
export type Kind = 'dust' | 'spark' | 'trail' | 'cash'
/** Per kind: count, r, g, b, alpha, life, life spread, start size, end size, speed, lift, gravity. */
const kinds: Record<Kind, number[]> = {
  dust: [6, 0.78, 0.72, 0.62, 0.55, 0.5, 0.25, 0.22, 0.62, 1.3, 0.9, -1.2],
  spark: [10, 1, 0.86, 0.42, 1, 0.35, 0.2, 0.09, 0.03, 3.6, 1.6, -7],
  trail: [1, 0.86, 0.86, 0.8, 0.32, 0.28, 0.08, 0.16, 0.34, 0.3, 0.4, 0],
  cash: [6, 0.46, 0.9, 0.52, 0.9, 0.45, 0.15, 0.12, 0.04, 1.1, 2.2, -4],
}
const code: Record<Kind, number> = { dust: 1, spark: 2, trail: 3, cash: 4 }
/** Pool size by tier: lite has no particles. */
export const particleCap = (tier: Tier) => (tier === 'max' ? 64 : tier === 'medium' ? 24 : 0)
/** Integer hash to 0..1. */
export function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
type Who = { hit: number; wallet: number }
/** The part of the simulation state the particles read (the optional `dashT` arrives with the dash step). */
export type Seen = { tick: number; result: string | null; runner: Who; chaser: Who }

export type Particles = ReturnType<typeof particles>
export function particles(tier: Tier) {
  const cap = particleCap(tier)
  if (!cap) return undefined
  const sparks = tier === 'max'
  const geometry = new T.PlaneGeometry(1, 1)
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const tint = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('tint', tint)
  const material = new T.ShaderMaterial({
    vertexShader: `attribute vec4 tint;varying vec4 vT;varying vec2 vP;
void main(){vT=tint;vP=position.xy*2.0;vec4 c=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.0);
c.xy+=position.xy*instanceMatrix[0].x;gl_Position=projectionMatrix*c;}`,
    fragmentShader: `varying vec4 vT;varying vec2 vP;
void main(){float f=max(0.0,1.0-dot(vP,vP));gl_FragColor=vec4(vT.rgb,vT.a*f*f);}`,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.InstancedMesh(geometry, material, cap)
  mesh.name = 'particles'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const matrix = mesh.instanceMatrix.array as Float32Array
  // Count 0 draws nothing; the mesh stays visible until the first update so shader warm-up compiles it.
  mesh.count = 0
  // Per slot: position, velocity, age, life, sizes, colour, alpha, gravity.
  const pos = new Float32Array(cap * 3),
    vel = new Float32Array(cap * 3),
    age = new Float32Array(cap),
    life = new Float32Array(cap),
    size = new Float32Array(cap * 2),
    rgba = new Float32Array(cap * 4),
    fall = new Float32Array(cap)
  let next = 0
  function emit(kind: Kind, x: number, y: number, z: number, seed: number) {
    if (kind === 'spark' && !sparks) kind = 'dust'
    const k = kinds[kind]
    for (let i = 0; i < k[0]; i++) {
      const s = next
      next = (next + 1) % cap
      const h = (seed * 8 + i) * 5 + code[kind]
      const a = hash(h) * Math.PI * 2,
        v = k[9] * (0.5 + 0.5 * hash(h + 101))
      pos[s * 3] = x
      pos[s * 3 + 1] = y
      pos[s * 3 + 2] = z
      vel[s * 3] = Math.cos(a) * v
      vel[s * 3 + 1] = k[10] * (0.6 + 0.4 * hash(h + 202))
      vel[s * 3 + 2] = Math.sin(a) * v
      age[s] = 0
      life[s] = k[5] + k[6] * hash(h + 303)
      size[s * 2] = k[7]
      size[s * 2 + 1] = k[8]
      rgba[s * 4] = k[1]
      rgba[s * 4 + 1] = k[2]
      rgba[s * 4 + 2] = k[3]
      rgba[s * 4 + 3] = k[4]
      fall[s] = k[11]
    }
  }
  /** Age, move and pack the live particles into the first instances; dt 0 only repacks. */
  function update(dt: number) {
    const d = Math.max(0, dt),
      drag = Math.max(0, 1 - 2.5 * d)
    let n = 0
    for (let s = 0; s < cap; s++) {
      if (life[s] <= 0) continue
      age[s] += d
      const t = age[s] / life[s]
      if (t >= 1) {
        life[s] = 0
        continue
      }
      vel[s * 3 + 1] += fall[s] * d
      for (let j = 0; j < 3; j++) {
        pos[s * 3 + j] += vel[s * 3 + j] * d
        vel[s * 3 + j] *= j === 1 ? 1 : drag
      }
      const m = n * 16
      matrix[m] = size[s * 2] + (size[s * 2 + 1] - size[s * 2]) * t
      matrix[m + 12] = pos[s * 3]
      matrix[m + 13] = pos[s * 3 + 1]
      matrix[m + 14] = pos[s * 3 + 2]
      for (let j = 0; j < 3; j++) tint.array[n * 4 + j] = rgba[s * 4 + j]
      tint.array[n * 4 + 3] = rgba[s * 4 + 3] * (1 - t)
      n++
    }
    if (n || mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      tint.needsUpdate = true
    }
    mesh.count = n
    mesh.visible = n > 0
  }
  // The last state seen: tick -1 means no baseline yet (first frame, a new run or a rewind emit nothing).
  let tick = -1,
    result: string | null = null
  const hit = [0, 0],
    wallet = [0, 0]
  function side(a: Who, at: T.Vector3, i: number, fresh: boolean, moved: boolean) {
    if (!fresh) {
      if (a.hit > hit[i]) emit('dust', at.x, at.y + 0.25, at.z, tick * 2 + i)
      if (a.wallet > wallet[i]) emit('cash', at.x, at.y + 0.95, at.z, tick * 2 + i)
      if (moved && tick % 2 === 0 && ((a as { dashT?: number }).dashT ?? 0) > 0) emit('trail', at.x, at.y + 0.15, at.z, tick * 2 + i)
    }
    hit[i] = a.hit
    wallet[i] = a.wallet
  }
  /** Compare the state with the last one seen, emit at the actors' positions, then advance by dt. */
  function watch(state: Seen, runner: T.Vector3, chaser: T.Vector3, dt: number) {
    const fresh = tick < 0 || state.tick < tick,
      moved = state.tick !== tick
    tick = state.tick
    side(state.runner, runner, 0, fresh, moved)
    side(state.chaser, chaser, 1, fresh, moved)
    if (!fresh && state.result === 'chaser' && result !== 'chaser')
      emit('spark', (runner.x + chaser.x) / 2, Math.max(runner.y, chaser.y) + 1.1, (runner.z + chaser.z) / 2, tick)
    result = state.result
    update(dt)
  }
  function dispose() {
    mesh.removeFromParent()
    mesh.dispose()
    geometry.dispose()
    material.dispose()
  }
  return { mesh, cap, emit, update, watch, dispose, arrays: [pos, vel, age, life, size, rgba, fall] as const }
}
