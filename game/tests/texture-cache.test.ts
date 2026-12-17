// S2: compressed files kept per page, textures per run, ImageBitmap decode closed after upload (skins/kit.ts).
// Plain node: fetch, createImageBitmap and Image are stubbed; the real GPU bytes are checked by tools/pixel-probe.mjs.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as T from 'three'

type Bitmap = { width: number; height: number; close: ReturnType<typeof vi.fn> }
let fetched: string[]
let bitmaps: Bitmap[]
let decodeImpl: (file: Blob, options: ImageBitmapOptions) => Promise<Bitmap>
const createImageBitmap = vi.fn((file: Blob, options: ImageBitmapOptions) => decodeImpl(file, options))
/** Image element stub: `decode` resolves; an AVIF probe (data: URL) fails so WebP files are used. */
class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  width = 0
  private url = ''
  set src(u: string) {
    this.url = u
    if (u.startsWith('data:')) queueMicrotask(() => this.onerror?.())
  }
  get src() {
    return this.url
  }
  decode() {
    this.width = 4
    return Promise.resolve()
  }
}

beforeEach(() => {
  vi.resetModules()
  fetched = []
  bitmaps = []
  createImageBitmap.mockClear()
  decodeImpl = async () => {
    const b = { width: 4, height: 2, close: vi.fn() }
    bitmaps.push(b)
    return b
  }
  vi.stubGlobal('fetch', (u: string) => {
    fetched.push(u)
    return Promise.resolve(new Response(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-type': 'image/webp', 'content-length': '4' } }))
  })
  vi.stubGlobal('createImageBitmap', createImageBitmap)
  vi.stubGlobal('Image', FakeImage)
})
afterEach(() => {
  vi.unstubAllGlobals()
})
const kit = () => import('../src/skins/kit')

it('decodes with exactly colorSpaceConversion none, premultiplyAlpha none, imageOrientation flipY; texture flipY false', async () => {
  const { texture, bitmapOptions } = await kit()
  const colour = await texture('faces')
  const data = await texture('asphalt_n', false, true)
  expect(bitmapOptions).toEqual({ colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' })
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
  for (const [file, options] of createImageBitmap.mock.calls) {
    expect(file).toBeInstanceOf(Blob)
    expect(options).toStrictEqual({ colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' })
  }
  expect(colour.flipY).toBe(false)
  expect(data.flipY).toBe(false)
  expect(colour.colorSpace).toBe(T.SRGBColorSpace)
  expect(data.colorSpace).toBe(T.NoColorSpace)
  expect(data.wrapS).toBe(T.RepeatWrapping)
  expect(colour.image).toBe(bitmaps[0])
  expect(colour.version).toBeGreaterThan(0)
})

it('closes the bitmap once it is uploaded (onUpdate), keeping the size', async () => {
  const { texture } = await kit()
  const t = await texture('faces')
  const b = bitmaps[0]
  expect(b.close).not.toHaveBeenCalled()
  t.onUpdate!(t) // what three does right after the upload
  expect(b.close).toHaveBeenCalledTimes(1)
  expect(t.onUpdate).toBeNull()
  expect(t.image).not.toBe(b)
  expect(t.image.width).toBe(4)
  expect(t.image.height).toBe(2)
})

it('two calls in one run give one texture (faces from the street and from the characters)', async () => {
  const { texture } = await kit()
  const a = texture('faces'),
    b = texture('faces')
  expect(b).toBe(a)
  expect(await b).toBe(await a)
  expect(fetched).toHaveLength(1)
  expect(createImageBitmap).toHaveBeenCalledTimes(1)
})

it('a new run decodes again from the one download', async () => {
  const { texture, endRun } = await kit()
  const first = await texture('faces')
  first.onUpdate!(first)
  endRun()
  const second = await texture('faces')
  expect(second).not.toBe(first)
  expect(second.image).toBe(bitmaps[1])
  expect(fetched).toHaveLength(1)
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
})

it('the end of a run closes bitmaps that were never uploaded', async () => {
  const { texture, endRun } = await kit()
  const t = await texture('cash')
  endRun()
  expect(bitmaps[0].close).toHaveBeenCalledTimes(1)
  expect(t.image.complete).toBe(false)
  await Promise.resolve()
  expect(createImageBitmap).toHaveBeenCalledTimes(1)
})

it('a texture drawn again after its bitmap was closed (dispose, lost context) is decoded again from the file, once', async () => {
  const { texture, endRun } = await kit()
  const t = await texture('faces')
  t.onUpdate!(t)
  const version = t.version
  // three reads `complete` before it uploads again; the closed image says no and asks for a new decode.
  expect(t.image.complete).toBe(false)
  expect(t.image.complete).toBe(false)
  await vi.waitFor(() => expect(t.image).toBe(bitmaps[1]))
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
  expect(t.version).toBeGreaterThan(version)
  t.onUpdate!(t)
  expect(bitmaps[1].close).toHaveBeenCalledTimes(1)
  // After the run ends nothing is decoded again.
  endRun()
  expect(t.image.complete).toBe(false)
  await Promise.resolve()
  expect(createImageBitmap).toHaveBeenCalledTimes(2)
  expect(fetched).toHaveLength(1)
})

it('falls back to the image path when createImageBitmap throws or is missing', async () => {
  const { texture, endRun } = await kit()
  decodeImpl = () => Promise.reject(new TypeError('option not supported'))
  const t = await texture('faces')
  expect(createImageBitmap).toHaveBeenCalledTimes(1)
  expect(t.image).toBeInstanceOf(FakeImage)
  expect(t.flipY).toBe(true)
  expect(t.colorSpace).toBe(T.SRGBColorSpace)
  expect(t.onUpdate).toBeNull()
  endRun()
  vi.stubGlobal('createImageBitmap', undefined)
  const n = await texture('paving_n', false, true)
  expect(n.image).toBeInstanceOf(FakeImage)
  expect(n.flipY).toBe(true)
  expect(n.colorSpace).toBe(T.NoColorSpace)
})

it('a failed download is retried by the next call', async () => {
  const { texture } = await kit()
  vi.stubGlobal('fetch', (u: string) => {
    fetched.push(u)
    return Promise.resolve(new Response(null, { status: 404 }))
  })
  await expect(texture('faces')).rejects.toThrow('404')
  vi.stubGlobal('fetch', (u: string) => {
    fetched.push(u)
    return Promise.resolve(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/webp' } }))
  })
  await expect(texture('faces')).resolves.toBeInstanceOf(T.Texture)
  expect(fetched).toHaveLength(2)
})

it('looks are made again for each run from the kept downloads (photo.ts resetLooks)', async () => {
  const { loadLooks, loaded, resetLooks } = await import('../src/photo')
  const { home } = await import('../src/content')
  const { endRun } = await kit()
  const a = await loadLooks(home.theme)
  expect(loaded.get(home.theme)).toBe(a)
  expect(a.runner?.cloth).toBe(a.chaser?.cloth)
  const downloads = fetched.length
  const decodes = createImageBitmap.mock.calls.length
  // One texture per name in a run: faces is shared by the street look and both characters.
  expect(a.street?.faces).toBeInstanceOf(T.Texture)
  expect(new Set(fetched).size).toBe(downloads)
  expect(decodes).toBe(downloads)
  // What render.ts dispose() does when the view goes.
  endRun()
  resetLooks()
  expect(loaded.has(home.theme)).toBe(false)
  const b = await loadLooks(home.theme)
  expect(b).not.toBe(a)
  expect(b.street?.faces === a.street?.faces).toBe(false)
  expect(fetched.length).toBe(downloads)
  expect(createImageBitmap.mock.calls.length).toBe(2 * decodes)
})

it('a look started before resetLooks does not fill the next run', async () => {
  const { loadLooks, loaded, resetLooks } = await import('../src/photo')
  const { home } = await import('../src/content')
  const stale = loadLooks(home.theme)
  resetLooks()
  await stale
  expect(loaded.has(home.theme)).toBe(false)
})

it('hero atlases: one download per page, decoded per figure with the same options (colour sRGB, normals data)', async () => {
  // No node typings in this project: the module name is built so tsc does not look it up.
  const { readFileSync } = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync(u: URL): Uint8Array<ArrayBuffer> }
  const root = new URL('..', import.meta.url)
  vi.stubGlobal('fetch', (u: string) => {
    fetched.push(u)
    const bytes = u.endsWith('.bin') ? readFileSync(new URL('.' + u, root)) : new Uint8Array([1, 2, 3])
    return Promise.resolve(new Response(bytes))
  })
  const { loadHuman } = await import('../src/visual/mh')
  const first = await loadHuman('mh-runner', 4, 'medium')
  const second = await loadHuman('mh-runner', 4, 'medium')
  expect(fetched).toEqual([expect.stringMatching(/mh-runner\.bin$/), expect.stringMatching(/mh-runner-1k\.webp$/), expect.stringMatching(/mh-runner_n-512\.webp$/)])
  expect(createImageBitmap).toHaveBeenCalledTimes(4)
  for (const [, options] of createImageBitmap.mock.calls) expect(options).toStrictEqual({ colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' })
  const maps = (h: typeof first) => {
    const mesh = h.root.getObjectByProperty('type', 'SkinnedMesh') as T.SkinnedMesh
    return (mesh.material as T.MeshStandardMaterial[])[0]
  }
  const a = maps(first),
    b = maps(second)
  expect(a.map).not.toBe(b.map)
  expect(a.map!.colorSpace).toBe(T.SRGBColorSpace)
  expect(a.normalMap!.colorSpace).toBe(T.NoColorSpace)
  expect(a.map!.flipY).toBe(false)
  expect(a.normalMap!.flipY).toBe(false)
  a.map!.onUpdate!(a.map!)
  expect(bitmaps.filter((x) => x.close.mock.calls.length)).toHaveLength(1)
  first.dispose()
  second.dispose()
})

it('a decode that lands after endRun closes its bitmap at once and is not armed into the ended run', async () => {
  const { texture, endRun } = await kit()
  let land!: () => void
  decodeImpl = () =>
    new Promise((resolve) => {
      land = () => {
        const b = { width: 4, height: 2, close: vi.fn() }
        bitmaps.push(b)
        resolve(b)
      }
    })
  const pending = texture('faces')
  await vi.waitFor(() => expect(createImageBitmap).toHaveBeenCalledTimes(1))
  endRun()
  land()
  const t = await pending
  expect(bitmaps[0].close).toHaveBeenCalledTimes(1)
  expect(t.image).not.toBe(bitmaps[0])
  expect(t.image.complete).toBe(false)
  expect(t.onUpdate).toBeNull()
  await Promise.resolve()
  // Not decoded again for the ended run; the next run decodes its own copy.
  expect(createImageBitmap).toHaveBeenCalledTimes(1)
  decodeImpl = async () => {
    const b = { width: 4, height: 2, close: vi.fn() }
    bitmaps.push(b)
    return b
  }
  expect((await texture('faces')).image).toBe(bitmaps[1])
})

it('old WebKit (every iOS browser before 17, Safari before 17) and Firefox before 98 keep the image path', async () => {
  const { bitmapDecodes } = await kit()
  const ua = {
    iosSafari16: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
    iosSafari17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1.2 Mobile/15E148 Safari/604.1',
    chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    macSafari16: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
    macSafari17: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
    firefox97: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:97.0) Gecko/20100101 Firefox/97.0',
    firefox120: 'Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0',
    criosIos16: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
    criosIos17: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
    chromeDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  }
  const old = Object.entries(ua).filter(([, u]) => !bitmapDecodes(u)).map(([k]) => k)
  expect(old).toEqual(['iosSafari16', 'macSafari16', 'firefox97', 'criosIos16'])
  // Where the gate says old, the decode never asks for a bitmap.
  vi.stubGlobal('navigator', { userAgent: ua.iosSafari16 })
  const t = await (await kit()).texture('faces')
  expect(createImageBitmap).not.toHaveBeenCalled()
  expect(t.image).toBeInstanceOf(FakeImage)
  expect(t.flipY).toBe(true)
})

it('a throwaway owner (debug-probe.ts) keeps its textures out of the live run and closes them when ended', async () => {
  const { fromBlob, newRun, endRun, texture } = await kit()
  const owner = newRun()
  const t = await fromBlob(new Blob([new Uint8Array([1])]), true, false, owner)
  expect(owner.live.has(t)).toBe(true)
  endRun() // the live run ending does not touch the probe's texture
  expect(bitmaps[0].close).not.toHaveBeenCalled()
  endRun(owner)
  expect(bitmaps[0].close).toHaveBeenCalledTimes(1)
  // The live run is still usable and was not replaced by ending the probe's owner.
  const live = await texture('faces')
  endRun(owner)
  expect(live.image).toBe(bitmaps[1])
})

it('the pixel probe lives in its own lazily loaded module (not in the debug.ts chunk)', async () => {
  const { readFileSync } = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync(u: URL, e: string): string }
  const source = readFileSync(new URL('../src/debug.ts', import.meta.url), 'utf8')
  expect(source).not.toMatch(/^import /m)
  expect(source).toMatch(/import\('\.\/debug-probe'\)/)
})
