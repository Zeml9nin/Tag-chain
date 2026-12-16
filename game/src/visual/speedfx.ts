import * as T from 'three'
import { config } from '../config'
/**
 * Speed feel (G1): a FOV kick over the camera's base FOV while the player moves faster than normal running or
 * sprints/lunges (rules 9 `dashT`), eased exponentially and never above base + `kickMax`; on max also speed lines,
 * one additive InstancedMesh of `lineCount` untextured quads that follows the camera and draws only while kicking.
 * Lite never builds this (tier.ts `fx` 0). View only: reads state, never writes it; no allocation per frame.
 */
export const kickMax = 8
/** Kick of a sprint or lunge at normal speed; speed above normal adds up to as much again (capped at `kickMax`). */
const kickDash = 4
/** Share above normal speed that earns the full speed part (a sprint is +23 %, a lunge +36 %). */
const over = 0.3
/** Ease rate per second: 63 % of the way in 1/rate s. */
const rate = 7
/** Smallest FOV change (degrees) worth a projection matrix update. */
export const fovStep = 0.05
export const lineCount = 48

/**
 * Target kick in degrees: `ratio` is speed over normal running speed, `dash` a sprint or lunge in progress. The first
 * 2 % over normal count as normal (z sums of speed / hz read a hair above it).
 */
export function kickTarget(ratio: number, dash: boolean) {
  const s = Math.min(1, Math.max(0, (ratio - 1.02) / over))
  return Math.min(kickMax, (dash ? kickDash : 0) + s * kickDash)
}
/** Exponential ease of the kick towards `target` over `dt` seconds (dt 0: unchanged); snaps within 0.01 deg. */
export function ease(kick: number, target: number, dt: number) {
  const t = Math.min(kickMax, Math.max(0, target))
  if (!(dt > 0)) return kick
  const next = t + (kick - t) * Math.exp(-rate * dt)
  return Math.abs(next - t) < 0.01 ? t : Math.min(kickMax, Math.max(0, next))
}
/** Stable per-line value in 0..1 (no Math.random: the same lines on every run). */
const hash = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/** The max tier's speed lines: one additive InstancedMesh, arrays allocated once. */
export function speedLines() {
  // One quad: width along x, length from z 0 (head, bright) to z -1 (tail, dark: additive black adds nothing).
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, -1, 0.5, 0, -1], 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0], 3))
  geometry.setIndex([0, 2, 1, 1, 2, 3])
  const material = new T.MeshBasicMaterial({
    color: 0xe8f0ff,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  })
  const mesh = new T.InstancedMesh(geometry, material, lineCount)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  mesh.name = 'speed-lines'
  const group = new T.Group()
  group.add(mesh)
  // Per line: screen offset at the reference depth, quad turn, width, length, travel phase.
  const sx = new Float32Array(lineCount),
    sy = new Float32Array(lineCount),
    width = new Float32Array(lineCount),
    len = new Float32Array(lineCount),
    phase = new Float32Array(lineCount),
    turns: T.Quaternion[] = []
  const axis = new T.Vector3(0, 0, 1)
  for (let i = 0; i < lineCount; i++) {
    const a = (i / lineCount + hash(i, 1) * 0.6 / lineCount) * Math.PI * 2,
      r = 0.55 + hash(i, 2) * 0.5
    sx[i] = Math.cos(a) * r
    sy[i] = Math.sin(a) * r
    width[i] = 0.012 + hash(i, 3) * 0.014
    len[i] = 1.2 + hash(i, 4) * 2.2
    phase[i] = hash(i, 5)
    turns.push(new T.Quaternion().setFromAxisAngle(axis, a + Math.PI / 2))
  }
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    s = new T.Vector3(),
    c = new T.Color()
  for (let i = 0; i < lineCount; i++) mesh.setColorAt(i, c.setRGB(0, 0, 0))
  // Visible with no instance until the first frame: compiled by the warm-up, drawn by nothing.
  mesh.count = 0
  const near = 1.2,
    far = 13,
    reference = 8
  return {
    group,
    mesh,
    /** kick in degrees, speed in m/s; follows `camera` (whose fov and aspect place the lines near the screen edge). */
    update(kick: number, speed: number, dt: number, camera: T.PerspectiveCamera) {
      const k = Math.min(1, Math.max(0, (kick - 2) / 4))
      const on = k > 0.01
      mesh.visible = on
      mesh.count = on ? lineCount : 0
      if (!on) return
      group.position.copy(camera.position)
      group.quaternion.copy(camera.quaternion)
      material.opacity = 0.55 * k
      const tanHalf = Math.tan((camera.fov * Math.PI) / 360) * reference,
        step = (Math.max(0, dt) * Math.max(6, speed) * 1.4) / (far - near)
      for (let i = 0; i < lineCount; i++) {
        let f = phase[i] + step
        f -= Math.floor(f)
        phase[i] = f
        p.set(sx[i] * tanHalf * camera.aspect, sy[i] * tanHalf, -(far - f * (far - near)))
        s.set(width[i], 1, len[i])
        mesh.setMatrixAt(i, m.compose(p, turns[i], s))
        // Fade in far away and out at the camera so no line pops.
        const v = Math.sin(f * Math.PI)
        mesh.setColorAt(i, c.setRGB(v, v, v))
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      mesh.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}

/**
 * Speed effects of one render: `fx` 1 the FOV kick, 2 also speed lines (added to `scene`). The speed is the player's
 * z change per simulation tick; the projection matrix is updated only when the FOV moves more than `fovStep`.
 */
export function speedFx(fx: 1 | 2, camera: T.PerspectiveCamera, scene: T.Object3D) {
  let base = camera.fov,
    applied = camera.fov,
    kick = 0,
    speed = 0,
    lastZ = 0,
    lastTick = -1
  const lines = fx === 2 ? speedLines() : undefined
  if (lines) scene.add(lines.group)
  return {
    lines,
    get kick() {
      return kick
    },
    /** After resize() set `camera.fov` to the new base: keep the kick on top (the caller updates the matrix). */
    rebase() {
      base = camera.fov
      applied = camera.fov = base + kick
    },
    /**
     * z and tick: the player's; normal: its normal running speed (m/s); dash: sprint or lunge ticks left; rest: the
     * run is over (back to base). Call after the camera is placed for the frame.
     */
    update(z: number, tick: number, normal: number, dash: boolean, rest: boolean, dt: number) {
      if (tick !== lastTick) {
        const n = tick - lastTick
        // A seek, restart or long gap (the endurance sampler) gives no speed reading.
        speed = lastTick >= 0 && n > 0 && n <= 30 ? ((z - lastZ) * config.hz) / n : 0
        lastTick = tick
        lastZ = z
      }
      const target = rest ? 0 : kickTarget(speed / normal, dash)
      kick = ease(kick, target, dt)
      const want = base + kick
      if (Math.abs(want - applied) > fovStep || (want !== applied && kick === target)) {
        camera.fov = applied = want
        camera.updateProjectionMatrix()
      }
      lines?.update(kick, speed, dt, camera)
    },
    dispose() {
      lines?.dispose()
    },
  }
}
