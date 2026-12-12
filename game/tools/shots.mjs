// Screenshots of menu, run, orbit at 0/90/180/270 degrees and result, per tier and viewport.
// Usage: npm run build && node tools/shots.mjs [outDir] [tiers]   (default ../docs/skin, "medium,lite")
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/skin'))
const tiers = (process.argv[3] ?? 'medium,lite').split(',')
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: 4317, strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (const tier of tiers)
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.error('pageerror', e.message))
    page.on('console', (m) => m.type() === 'error' && console.error('console', m.text()))
    const shot = async (name) => {
      const path = join(out, `${tier === 'lite' ? 'lite' : 'photo'}-${vp.name}-${name}.jpg`)
      await page.screenshot({ path, type: 'jpeg', quality: 78 })
      console.log(path)
    }
    await page.goto(`${base}?tier=${tier}&debug`)
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await wait(1200)
    await shot('menu')
    await page.click('#runner')
    await page.waitForSelector('aside', { timeout: 60000 })
    await page.waitForFunction(() => window.tagChain.stats.frames.length > 30)
    await wait(2500)
    await page.evaluate(() => Object.assign(window.tagChain, { paused: true, angle: 1e-6 }))
    await wait(400)
    await shot('run')
    for (const deg of [0, 90, 180, 270]) {
      await page.evaluate((a) => (window.tagChain.angle = a), deg === 0 ? 1e-6 : (deg * Math.PI) / 180)
      await wait(500)
      await shot(`orbit-${deg}`)
    }
    await page.evaluate(() => Object.assign(window.tagChain, { angle: null, paused: false, timeScale: 25 }))
    await page.waitForSelector('article', { timeout: 120000 })
    await wait(500)
    await shot('result')
    await context.close()
  }
await browser.close()
await server.close()
