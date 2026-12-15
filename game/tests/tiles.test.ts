import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { margin, streetTiles, tileLights } from '../src/visual/tiles'
import { segments } from '../src/routes'
import { streetFor } from '../src/visual/tiers'

function fixture() {
  const targets: T.WebGLRenderTarget[] = []
  const render = vi.fn()
  const renderer = {
    initRenderTarget(t: T.WebGLRenderTarget) { targets.push(t) },
    compileAsync: async () => {},
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render,
  }
  const tiles = streetTiles(renderer as unknown as T.WebGLRenderer)
  return { tiles, render, targets, warm: () => tiles.warm(new T.Scene(), new T.Camera()) }
}

it('keeps three targets, reuses the same section and never bakes at a seam', async () => {
  const { tiles, targets, render, warm } = fixture()
  await warm()
  for (let i = 0; i < 10; i++) {
    tiles.section(i, 'street', 0, -108 * i, 0)
    tiles.roof(-8.5, 108 * i, 12, 14)
    tiles.advance(i, true)
    expect(render).toHaveBeenCalledTimes(i)
    tiles.advance(i, false)
    tiles.section(i, 'street', 0, -108 * i, 0)
    tiles.advance(i, false)
    expect(render).toHaveBeenCalledTimes(i + 1)
  }
  expect(targets).toHaveLength(3)
  expect(targets.every(t => t.texture.format === T.RedFormat && !t.depthBuffer)).toBe(true)
  const release = vi.fn()
  targets.forEach(t => t.addEventListener('dispose', release))
  tiles.dispose()
  tiles.advance(11, false)
  expect(release).toHaveBeenCalledTimes(3)
  expect(render).toHaveBeenCalledTimes(10)
})

it('leaves cold, deferred and unsupported sections at original light', async () => {
  const { tiles, render, warm } = fixture()
  tiles.section(0, 'crossing', 0, 0, 0)
  tiles.section(1, 'pavement', 0, -108, 0)
  tiles.advance(0, false)
  expect(tiles.weights.length()).toBe(0)
  await warm()
  tiles.advance(0, false)
  expect(tiles.weights.x).toBeGreaterThan(0)
  expect(tiles.weights.y).toBe(0)
  tiles.advance(0, false)
  expect(tiles.weights.y).toBeGreaterThan(0)
  tiles.section(1, 'plaza', 0, -108, 0)
  tiles.advance(1, false)
  expect(tiles.weights.y).toBe(0)
  expect(render).toHaveBeenCalledTimes(2)
  tiles.dispose()
})

it('lights every route type of every set, each through its registry entry', async () => {
  for (const type of segments.all()) expect(tileLights.all().some((t) => t.id === type.id)).toBe(true)
  const { tiles, render, warm } = fixture()
  await warm()
  for (const [i, kind] of ['turn', 'courtyard', 'park', 'underpass'].entries()) {
    tiles.section(i, kind, 0, -108 * i, 0, kind === 'turn' ? 1 : 0)
    tiles.advance(i, false)
    expect(render).toHaveBeenCalledTimes(i + 1)
    tiles.advance(i, false)
    expect(tiles.weights.getComponent(i % 3)).toBeGreaterThan(0)
  }
  tiles.dispose()
})

it('bakes the tunnel base and lamp light over the margin before the section, and soft crown shade near the path only', async () => {
  const { tiles, render, warm } = fixture()
  await warm()
  const drawn = () => {
    const [bake, camera] = render.mock.calls[render.mock.calls.length - 1] as [T.Scene, T.OrthographicCamera]
    return { camera, layers: bake.children.filter((m) => m.visible).map((m) => (m as T.Mesh).geometry.drawRange.count) }
  }
  tiles.section(0, 'underpass', 0, 0, 0)
  tiles.pool(0, 20, 3)
  tiles.advance(0, false)
  const tunnel = drawn()
  // Base and light layers drawn; the bake also covers the end of the section before.
  expect(tunnel.layers.length).toBe(2)
  expect(tunnel.camera.bottom).toBe(-margin)
  tiles.section(1, 'park', 0, -108, 0)
  tiles.canopy(-7, 108 + 15, 4.1, 1.4)
  tiles.advance(1, false)
  const near = drawn().layers[0]
  expect(near).toBeGreaterThan(0)
  // A crown whose shade cannot reach the path is not drawn.
  tiles.section(2, 'park', 0, -216, 0)
  tiles.canopy(-7, 216 + 15, 4.1, 1.4)
  tiles.canopy(30, 216 + 15, 4.1, 1.4)
  tiles.advance(1, false)
  expect(drawn().layers).toEqual([near])
  tiles.dispose()
})

it('leaves lite and non-photo runs outside the photo lighting path', () => {
  const map = new T.Texture()
  const photo = { asphalt: map, paving: map, facades: map, build: vi.fn() }
  expect(streetFor('lite', photo)).toBe(false)
  expect(streetFor('medium')).toBe(false)
  expect(streetFor('max', { ...photo, asphalt: undefined })).toBe(false)
  expect(streetFor('medium', photo)).toBe(true)
  expect(streetFor('max', photo)).toBe(true)
})
