// Regenerates every photo-skin texture from code: node tools/make-assets.mjs [--preview <dir>]
// Paints in headless Chromium (canvas 2D), then encodes each image as WebP and AVIF with sharp and
// keeps the smaller file. Needs Playwright with Chromium installed (not a project dependency).
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '../src/skins/assets')
const preview = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null
const { chromium } = createRequire(import.meta.url)('playwright')

/** Painter name -> quality settings. Normal maps keep more quality; AVIF is only kept if it is smaller. */
const jobs = {
  asphalt: { webp: 78, avif: 52 },
  paving: { webp: 78, avif: 52 },
  facades: { webp: 80, avif: 55 },
  props: { webp: 80, avif: 55 },
  skyline: { webp: 78, avif: 50 },
  runner: { webp: 82, avif: 58 },
  chaser: { webp: 82, avif: 58 },
}
const normals = { webp: 86, avif: 70, size: 256 }
const formats = process.argv.includes('--webp-only') ? ['webp'] : ['webp', 'avif']

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent('<!doctype html><meta charset="utf-8"><body>')
await page.evaluate((layout) => (window.layout = layout), JSON.parse(readFileSync(join(here, '../src/skins/layout.json'), 'utf8')))
for (const file of ['core.js', 'street.js', 'people.js']) await page.addScriptTag({ path: join(here, 'paint', file) })
await page.evaluate(() => document.fonts.ready)

mkdirSync(out, { recursive: true })
for (const f of readdirSync(out)) rmSync(join(out, f))
if (preview) mkdirSync(preview, { recursive: true })
const rows = []
for (const [job, q] of Object.entries(jobs)) {
  const images = await page.evaluate((name) => {
    const result = window.paint[name]()
    return Object.fromEntries(Object.entries(result).map(([k, c]) => [k, c.toDataURL('image/png')]))
  }, job)
  for (const [name, url] of Object.entries(images)) {
    const png = Buffer.from(url.split(',')[1], 'base64')
    if (preview) writeFileSync(join(preview, name + '.png'), png)
    const quality = name.endsWith('_n') ? normals : q
    const encoded = {}
    const src = quality.size ? await sharp(png).resize(quality.size).png().toBuffer() : png
    for (const f of formats)
      encoded[f] =
        f === 'webp'
          ? await sharp(src).webp({ quality: quality.webp, effort: 6, alphaQuality: 90 }).toBuffer()
          : await sharp(src).avif({ quality: quality.avif, effort: 7 }).toBuffer()
    // WebP is always shipped; AVIF is shipped beside it when smaller, and used where the browser decodes it.
    const pick = formats.reduce((a, b) => (encoded[b].length < encoded[a].length ? b : a))
    writeFileSync(join(out, `${name}.webp`), encoded.webp)
    if (pick === 'avif') writeFileSync(join(out, `${name}.avif`), encoded.avif)
    const meta = await sharp(src).metadata()
    rows.push({ name, size: `${meta.width}x${meta.height}`, png: png.length, webp: encoded.webp?.length, avif: encoded.avif?.length, kept: pick })
  }
}
await browser.close()
console.table(rows)
