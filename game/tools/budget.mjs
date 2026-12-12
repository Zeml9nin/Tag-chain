// Enforces the size, texture and scene budgets on the production build. Usage: npm run budget [-- --static-only]
// Static part: reads dist/ and its Vite manifest. Runtime part: serves dist/ and plays a medium-tier run in
// headless Chromium (Playwright, not a project dependency) to read draw calls and triangles from three.js.
// Frame times are printed but not enforced: headless Chromium renders on the CPU, so they say nothing about a phone.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, '../dist')
const KB = 1024,
  MB = 1024 * 1024
const limits = {
  critical: 220 * KB,
  theme: 1.2 * MB,
  characters: 400 * KB,
  firstPhoto: 1.8 * MB,
  site: 10 * MB,
  textureMemory: 64 * MB,
  tiling: 512,
  atlas: 1024,
  normals: 2,
  triangles: 100_000,
  calls: 120,
}
/** Images of the Kyiv photo theme and of the two characters (names before the hash). Atlases may be 1024 px. */
const themeImages = ['asphalt', 'asphalt_n', 'paving', 'paving_n', 'facades', 'props', 'skyline', 'cash']
/** `cast` is the officers' and pedestrians' fabric atlas: counted with the characters. */
const characterImages = ['runner', 'chaser', 'cast']
const atlases = ['facades', 'props', 'skyline', 'runner', 'chaser']
/** Runtime textures made in code on the photo tiers: blob shadow 64x64 and a 64 px PMREM environment (upper bound). */
const runtimeTextures = 1 * MB

const failures = []
const rows = []
function check(name, value, limit, unit = 'bytes') {
  const ok = value <= limit
  if (!ok) failures.push(name)
  const fmt = (v) => (unit === 'bytes' ? `${(v / KB).toFixed(1)} KB` : String(Math.round(v)))
  rows.push({ budget: name, measured: fmt(value), limit: fmt(limit), ok: ok ? 'yes' : 'NO' })
}
const size = (f) => statSync(join(dist, f)).size
const gz = (f) => gzipSync(readFileSync(join(dist, f)), { level: 9 }).length
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'))
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry)
function staticClosure(key, seen = new Set()) {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const k of manifest[key].imports ?? []) staticClosure(k, seen)
  return seen
}
const critical = staticClosure(entryKey)
const criticalFiles = ['index.html', ...[...critical].flatMap((k) => [manifest[k].file, ...(manifest[k].css ?? [])])]
check('Critical path (HTML+JS+CSS, gzip)', criticalFiles.reduce((s, f) => s + gz(f), 0), limits.critical)

// Lazy chunks reached from the entry's dynamic imports, minus the critical path.
const lazy = (match) => {
  const keys = new Set()
  for (const k of manifest[entryKey].dynamicImports ?? []) if (match.test(k)) staticClosure(k, keys)
  return [...keys].filter((k) => !critical.has(k))
}
const themeChunks = lazy(/skins\/kyiv\.ts$/)
const characterChunks = lazy(/skins\/people\.ts$/).filter((k) => !themeChunks.includes(k))
const assets = readdirSync(join(dist, 'assets'))
const imageName = (f) => basename(f).replace(/-[\w-]{8}\.(webp|avif)$/, '')
const images = assets.filter((f) => /\.(webp|avif)$/.test(f))
const unknown = images.filter((f) => ![...themeImages, ...characterImages].includes(imageName(f)))
if (unknown.length) failures.push(`Unclassified images: ${unknown.join(', ')}`)
/** Worst case per image: the larger of its WebP and AVIF files (the browser downloads one). */
function imageBytes(names) {
  return names.reduce((sum, n) => {
    const files = images.filter((f) => imageName(f) === n)
    if (!files.length) failures.push(`Missing image ${n}`)
    return sum + Math.max(0, ...files.map((f) => size(join('assets', f))))
  }, 0)
}
const jsBytes = (keys) => keys.reduce((s, k) => s + gz(manifest[k].file), 0)
const theme = jsBytes(themeChunks) + imageBytes(themeImages)
const characters = jsBytes(characterChunks) + imageBytes(characterImages)
check("New gameplay art", imageBytes(["cash"]), 300 * KB)
const criticalBytes = criticalFiles.reduce((s, f) => s + gz(f), 0)
check('Kyiv photo theme, transferred', theme, limits.theme)
check('Both characters, transferred', characters, limits.characters)
check('Before first playable photo frame', criticalBytes + theme + characters, limits.firstPhoto)
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [statSync(join(d, f)).size]))
check('Whole published site', walk(dist).reduce((a, b) => a + b, 0), limits.site)

let memory = runtimeTextures
let normals = 0
for (const n of [...themeImages, ...characterImages]) {
  const file = images.find((f) => imageName(f) === n && f.endsWith('.webp'))
  const { width, height } = await sharp(join(dist, 'assets', file)).metadata()
  memory += (width * height * 4 * 4) / 3
  const cap = atlases.includes(n) ? limits.atlas : limits.tiling
  check(`Texture size ${n} (px)`, Math.max(width, height), cap, 'count')
  if (n.endsWith('_n')) normals++
}
check('Decoded texture memory, medium tier (with mipmaps)', memory, limits.textureMemory)
check('Normal maps', normals, limits.normals, 'count')

if (!process.argv.includes('--static-only')) {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const { preview } = await import('vite')
  const server = await preview({ root: join(here, '..'), preview: { port: 4318, strictPort: true }, logLevel: 'warn' })
  const base = server.resolvedUrls.local[0]
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const frames = {}
  for (const tier of ['lite', 'medium']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
    await page.goto(`${base}?tier=${tier}&debug`)
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.click('#runner')
    await page.waitForSelector('aside')
    let calls = 0,
      triangles = 0
    const sample = async () => {
      const s = await page.evaluate(() => window.tagChain.stats)
      calls = Math.max(calls, s.calls)
      triangles = Math.max(triangles, s.triangles)
    }
    await page.evaluate(() => (window.tagChain.stats.frames.length = 0))
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(250)
      await sample()
    }
    frames[tier] = await page.evaluate(() => [...window.tagChain.stats.frames].sort((a, b) => a - b))
    for (const a of [0.0001, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      await page.evaluate((x) => (window.tagChain.angle = x), a)
      await page.waitForTimeout(300)
      await sample()
    }
    if (tier === 'medium') {
      check('On-screen triangles, medium tier (max)', triangles, limits.triangles, 'count')
      check('Draw calls, medium tier (max)', calls, limits.calls, 'count')
    } else rows.push({ budget: `Lite tier: max triangles / draw calls`, measured: `${triangles} / ${calls}`, limit: '-', ok: 'info' })
    await page.close()
  }
  await browser.close()
  await server.close()
  for (const [tier, f] of Object.entries(frames)) {
    const med = f[f.length >> 1] ?? 0,
      p95 = f[Math.floor(f.length * 0.95)] ?? 0
    rows.push({ budget: `Frame time ${tier}, headless Chromium (SwiftShader, NOT a phone)`, measured: `median ${med.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`, limit: 'not enforced', ok: 'info' })
  }
}
console.table(rows)
if (failures.length) {
  console.error('Budget exceeded:', failures.join('; '))
  process.exit(1)
}
console.log('All budgets pass.')
