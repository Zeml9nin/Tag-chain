// Screenshots of menu, run, orbit at 0/90/180/270 degrees and result, per tier and viewport.
// Usage: npm run build && node tools/shots.mjs [outDir] [tiers]   (default ../docs/v3, "lite,medium,max")
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/v3'))
const tiers = (process.argv[3] ?? 'lite,medium,max').split(',')
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: 4317, strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
mkdirSync(join(out, 'characters'), { recursive: true })
for (const tier of tiers)
  for (const role of ['runner', 'chaser']) {
    if (role === 'chaser' && tier !== 'medium') continue
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'uk-UA' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    const shot = async (name, options = {}) => {
      await page.evaluate(async (opts) => {
        Object.assign(window.tagChain, opts)
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      }, options)
      await page.screenshot({ path: join(out, name + '.jpg'), quality: 90 })
    }
    if (role === 'runner') await shot(tier + '-menu')
    await page.evaluate((role) => {
      document.querySelector('#' + role).click()
    }, role)
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0)
    await page.evaluate(() => (window.tagChain.paused = true))
    if (role === 'runner') {
      const seen = new Set()
      for (let i = 0; i < 24 && seen.size < 4; i++) {
        const distance = i * 108 + 26
        const name = await page.evaluate(async (d) => {
          Object.assign(window.tagChain, { distance: d, angle: 0 })
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
          return window.tagChain.stats.section
        }, distance)
        if (seen.has(name)) continue
        seen.add(name)
        if (name === 'crossing') {
          await page.evaluate(
            (d) => {
              const s = window.tagChain
              s.distance = d.distance
            },
            { distance: i * 108 + 5 },
          )
        }
        await shot(tier + '-' + name)
        if (name === 'turn' && tier === 'medium')
          for (const deg of [0, 90, 180, 270])
            await shot('bend-' + deg, { distance: i * 108 + 54, angle: (deg * Math.PI) / 180 })
      }
      if (seen.size !== 4) throw Error('Missing segment')
    }
    if (tier === 'medium')
      for (const pose of ['run', 'lean', 'stumble', 'fall', 'rise', 'stop', 'caught'])
        await shot('characters/' + role + '-' + pose, {
          distance: 14,
          pose,
          angle: ['fall', 'rise'].includes(pose) ? 1.9 : 2.78,
        })
    await page.close()
  }
await browser.close()
await server.close()
