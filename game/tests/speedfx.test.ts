import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { ease, fovStep, kickMax, kickTarget, lineCount, speedFx } from '../src/visual/speedfx'
import { config } from '../src/config'
import { options } from '../src/tier'

const dt = 1 / 60
/** Drive `n` frames, one simulation tick each, at `speed` m/s. */
function drive(fx: ReturnType<typeof speedFx>, from: { z: number; tick: number }, n: number, speed: number, dash: boolean, rest = false) {
  for (let i = 0; i < n; i++) {
    from.tick++
    from.z += speed / config.hz
    fx.update(from.z, from.tick, config.speed.runner, dash, rest, dt)
  }
}

describe('speed feel (S7)', () => {
  it('tiers: lite has no speed effects, medium the kick, max also the lines', () => {
    expect([options('lite', 1).fx, options('medium', 1).fx, options('max', 1).fx]).toEqual([0, 1, 2])
  })

  it('kick target stays within 0..8 deg; normal running and rest give none', () => {
    expect(kickTarget(1, false)).toBe(0)
    expect(kickTarget(0, false)).toBe(0)
    expect(kickTarget(-3, true)).toBe(4)
    expect(kickTarget(1, true)).toBe(4)
    expect(kickTarget(5, true)).toBe(kickMax)
    expect(kickTarget(5, false)).toBe(4)
    expect(ease(3, 6, 0)).toBe(3)
    expect(ease(0, 50, 10)).toBe(kickMax)
  })

  it('fov never exceeds base + 8, returns exactly to base at rest, and copes with dt 0 and resize', () => {
    const camera = new T.PerspectiveCamera(65, 0.5, 0.05, 110)
    const fx = speedFx(1, camera, new T.Scene())
    const at = { z: 0, tick: 0 }
    drive(fx, at, 30, config.speed.runner, false)
    expect(camera.fov).toBe(65)
    let top = 0
    for (let i = 0; i < 240; i++) {
      drive(fx, at, 1, config.speed.runner * 3, true)
      top = Math.max(top, camera.fov)
    }
    expect(top).toBeLessThanOrEqual(65 + kickMax)
    expect(top).toBeGreaterThan(65 + kickMax - 0.1)
    // dt 0 (the endurance sampler): nothing moves.
    const held = camera.fov
    fx.update(at.z + 50, at.tick + 90, config.speed.runner, false, false, 0)
    expect(camera.fov).toBe(held)
    // A resize to a landscape base keeps the kick on top of the new base.
    camera.fov = 54
    fx.rebase()
    expect(camera.fov).toBeCloseTo(54 + fx.kick, 6)
    drive(fx, at, 240, 0, false, true)
    expect(fx.kick).toBe(0)
    expect(camera.fov).toBe(54)
  })

  it('updates the projection matrix only when the fov moves more than 0.05 deg', () => {
    const camera = new T.PerspectiveCamera(65, 0.5, 0.05, 110)
    const fx = speedFx(1, camera, new T.Scene())
    const spy = vi.spyOn(camera, 'updateProjectionMatrix')
    const at = { z: 0, tick: 0 }
    drive(fx, at, 120, config.speed.runner, false)
    expect(spy).not.toHaveBeenCalled()
    let previous = camera.fov
    for (let i = 0; i < 300; i++) {
      drive(fx, at, 1, config.speed.runner * 1.1 + (i % 2) * 0.01, (i >> 6) % 2 === 0)
      if (camera.fov !== previous) {
        const moved = Math.abs(camera.fov - previous)
        // Below the step only the final settle on the exact target is applied.
        if (moved <= fovStep) expect([65, 65 + kickTarget(1.1, false), 65 + kickTarget(1.1, true)].some((f) => Math.abs(f - camera.fov) < 0.02)).toBe(true)
        previous = camera.fov
      }
    }
    const calls = spy.mock.calls.length
    expect(calls).toBeGreaterThan(0)
    expect(calls).toBeLessThan(300)
  })

  it('speed lines: one InstancedMesh of 48 quads, hidden at rest, arrays never reallocated', () => {
    const camera = new T.PerspectiveCamera(65, 0.5, 0.05, 110)
    const scene = new T.Scene()
    const fx = speedFx(2, camera, scene)
    const lines = fx.lines!
    expect(lines.group.parent).toBe(scene)
    expect(lines.mesh.geometry.index!.count / 3).toBe(2)
    expect(lines.mesh.instanceMatrix.count).toBe(lineCount)
    expect((lines.mesh.material as T.MeshBasicMaterial).depthWrite).toBe(false)
    expect((lines.mesh.material as T.MeshBasicMaterial).blending).toBe(T.AdditiveBlending)
    expect((lines.mesh.material as T.MeshBasicMaterial).map).toBeNull()
    const matrices = lines.mesh.instanceMatrix.array,
      colours = lines.mesh.instanceColor!.array,
      position = lines.mesh.geometry.attributes.position.array
    const at = { z: 0, tick: 0 }
    drive(fx, at, 60, config.speed.runner, false)
    expect(lines.mesh.visible).toBe(false)
    expect(lines.mesh.count).toBe(0)
    drive(fx, at, 120, config.speed.runner * 1.4, true)
    expect(lines.mesh.visible).toBe(true)
    expect(lines.mesh.count).toBe(lineCount)
    drive(fx, at, 600, config.speed.runner * 1.4, (at.tick >> 5) % 2 === 0)
    drive(fx, at, 240, 0, false, true)
    expect(lines.mesh.visible).toBe(false)
    expect(lines.mesh.count).toBe(0)
    expect(lines.mesh.instanceMatrix.array).toBe(matrices)
    expect(lines.mesh.instanceColor!.array).toBe(colours)
    expect(lines.mesh.geometry.attributes.position.array).toBe(position)
    fx.dispose()
    expect(lines.group.parent).toBeNull()
  })
})
