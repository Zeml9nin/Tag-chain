import * as T from 'three'
import { fromBlob, imageTexture } from './skins/kit'
/**
 * Owner playtest hooks read from the page address (`?debug` only): `stage=N` (rules 7 sets, 1-based), `set=<id>` (a
 * run on that set instead of the opponent's) and `metro` (with a set that has metro runs: a seed whose first metro
 * run starts within two sections of the stage start, see main.ts `trial`). Pure, so tests can call it.
 */
export function playtest(search: string) {
  const q = new URLSearchParams(search)
  const on = q.has('debug')
  const n = Number(q.get('stage'))
  const set = q.get('set')
  return {
    stage: on && Number.isInteger(n) && n >= 1 ? n : null,
    set: on && set && /^[a-z0-9-]{1,32}$/.test(set) ? set : null,
    metro: on && q.has('metro'),
  }
}
const asked = playtest(typeof location === 'undefined' ? '' : location.search)
/**
 * Test hooks, active only with `?debug` in the URL (used by tools/shots.mjs and tools/budget.mjs).
 * minute and weather fix the time of day and the weather of the look.
 * auto lets the autopilot play the local role, angle fixes the view angle around the player (capture and budget tools only; the game camera never turns), tick fixes the drawn tick, paused stops the simulation clock, timeScale speeds it up.
 * stats holds the last frame's draw calls and triangles and recent frame times.
 */
export const debug = {
  on: typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'),
  endurance: null as null | (() => void),
  /** Capture-only: underground variants on the current run's route from a given section (see endurance.ts). */
  preview: null as null | ((types?: string[], from?: number) => [string, number][]),
  /** Calls and triangles sampled in each underground variant (see endurance.ts). */
  underground: null as null | (() => unknown[]),
  distance: null as number | null,
  pose: null as import('./look').Pose | null,
  angle: null as number | null,
  /** Overrides the drawn tick (traffic, van, officers) without running the simulation. */
  tick: null as number | null,
  /** Time of day: fixes the day clock in minutes (null: the run's own clock, see visual/daytime.ts). */
  minute: null as number | null,
  /** Weather id of the day look (null: the run's own seeded weather). */
  weather: null as string | null,
  /** Route of the current run, for tools that look up sections, cars and vans. */
  route: null as import('./routes').Route | null,
  /** Camera position of the look-dev slice (src/visual/slice.ts). */
  view: null as string | null,
  /** Last loading screen: kind (menu or run), tier drawn, milliseconds per step and in total (see main.ts). */
  loaded: null as null | { kind: string; tier: string; ms: Record<string, number>; total: number; timedOut: boolean; skipped: string[] },
  /** Shader programs and textures on the GPU when the loading screen ended (render.ts `steps`). */
  warm: null as null | { programs: number; textures: number },
  paused: false,
  /**
   * Owner playtest (`?debug&stage=N`, rules 7 sets only): the run starts at the first section of stage N (1-based)
   * at that section's nominal tick, the opponent plays on the autopilot, and the run stores no recording and leaves
   * the wallet as it was.
   */
  stage: asked.stage,
  /**
   * Owner playtest (`?debug&set=city-8`): the run uses this set (and the opponent's seed) instead of the opponent's
   * set; like the stage start, the opponent plays on the autopilot and the run stores no recording and leaves the wallet.
   */
  set: asked.set,
  /** Owner playtest (`?debug&set=city-8&metro`): start a few seconds before a metro run (see main.ts `trial`). */
  metro: asked.metro,
  /** The local role plays itself (runner: the attentive bot, chaser: the autopilot); actions are recorded as inputs. */
  auto: false,
  timeScale: 1,
  stats: {
    bakeMs: 0,
    bakes: 0,
    traffic: false,
    geometries: 0,
    section: '',
    tick: 0,
    calls: 0,
    triangles: 0,
    textures: 0,
    programs: 0,
    frames: [] as number[],
    tier: 'lite' as string,
    /** True once the MakeHuman runner and chaser replaced the photo figures (medium and max). */
    heroes: false,
  },
  /** Capture tool only (tools/pixel-probe.mjs): texture bytes of an image through the old and the new decode path. */
  pixelProbe,
}
/**
 * Upload an image (bytes and MIME type) as a colour and as a data texture through the old image path and the
 * ImageBitmap path of skins/kit.ts, draw each texel by texel into a render target of the image's size with a plain
 * shader, and read the bytes back (rows bottom first, as WebGL reads them). Own renderer, disposed at the end; never
 * part of the game's frames.
 */
async function pixelProbe(bytes: number[], type: string) {
  const file = new Blob([new Uint8Array(bytes)], { type })
  const renderer = new T.WebGLRenderer({ antialias: false })
  const camera = new T.Camera()
  const geometry = new T.PlaneGeometry(2, 2)
  const out: Record<string, { width: number; height: number; flipY: boolean; closed: boolean; rgba: number[] }> = {}
  try {
    for (const color of [true, false])
      for (const path of ['image', 'bitmap'] as const) {
        const t = path === 'image' ? await imageTexture(file, color) : await fromBlob(file, color)
        t.minFilter = t.magFilter = T.NearestFilter
        t.generateMipmaps = false
        const { width, height } = t.image as { width: number; height: number }
        const target = new T.WebGLRenderTarget(width, height, { depthBuffer: false })
        const material = new T.RawShaderMaterial({
          glslVersion: T.GLSL3,
          uniforms: { map: { value: t } },
          vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: 'precision highp float; uniform sampler2D map; in vec2 vUv; out vec4 colour; void main() { colour = texture(map, vUv); }',
        })
        renderer.setRenderTarget(target)
        renderer.render(new T.Mesh(geometry, material), camera)
        const rgba = new Uint8Array(width * height * 4)
        renderer.readRenderTargetPixels(target, 0, 0, width, height, rgba)
        renderer.setRenderTarget(null)
        const image = t.image as { complete?: boolean; close?: unknown }
        out[(color ? 'colour' : 'data') + '-' + path] = { width, height, flipY: t.flipY, closed: image.complete === false && !image.close, rgba: [...rgba] }
        material.dispose()
        target.dispose()
        t.dispose()
      }
  } finally {
    geometry.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return out
}
if (debug.on) Object.assign(globalThis, { tagChain: debug })
