// In-game screenshots of the cast (behind the runner and in the orbit) at a grandmother's and a woman's strike.
// Usage: npm run build && node tools/cast/game-shots.mjs [outDir]. The runner is steered with the game's own bot,
// frames are delivered by hand (as in tools/orbit.mjs) and the camera angle is fixed with the ?debug hooks.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, preview } from 'vite'
const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const out = resolve(process.argv[2] ?? join(root, '../docs/v2'))
mkdirSync(out, { recursive: true })
// The first opponent of an empty store for a runner is the first scripted chaser.
const vite = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
const { course, actor, advance } = await vite.ssrLoadModule('/src/simulation.ts')
const { steer } = await vite.ssrLoadModule('/src/bot.ts')
const { scriptedRecordings } = await vite.ssrLoadModule('/src/recordings.ts')
const { config: c, limit } = await vite.ssrLoadModule('/src/config.ts')
const seed = scriptedRecordings().find((r) => r.role === 'chaser').seed
await vite.close()
const items = course(seed)
const a = actor(c.lead)
const inputs = []
for (let t = 0; t < limit; t++) {
  const actions = steer(a, 'runner', items, t + 1)
  for (const x of actions) inputs.push([t, x])
  advance(a, 'runner', actions, items, () => {}, t + 1)
}
const strikes = items.filter((i) => i.strike !== undefined).map((i) => ({ id: i.helper.id, tick: i.strike, officer: i.obstacle.id }))
const granny = strikes.find((s) => s.id === 'scarf' || s.id === 'beret')
const woman = strikes.find((s) => s.id === 'trench' || s.id === 'puffer')
console.log({ seed, strikes })
const plan = [
  { tick: granny.tick - 40, shots: { 'v2-officers-behind': 1e-6 } },
  { tick: granny.tick + 4, shots: { 'v2-granny-swing-behind': 1e-6, 'v2-granny-swing-orbit-60': Math.PI / 3, 'v2-granny-swing-orbit-120': (2 * Math.PI) / 3, 'v2-granny-swing-orbit-200': (200 * Math.PI) / 180 } },
  { tick: woman.tick + 4, shots: { 'v2-woman-swing-behind': 1e-6, 'v2-woman-swing-orbit-100': (100 * Math.PI) / 180, 'v2-woman-swing-orbit-250': (250 * Math.PI) / 180 } },
].sort((p, q) => p.tick - q.tick)

const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ root, preview: { port: 4322, strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(server.resolvedUrls.local[0] + '?tier=medium&debug')
await page.waitForFunction(() => window.tagChain?.stats.tier === 'medium', null, { timeout: 60000 })
await page.evaluate(() => {
  const queue = []
  let now = performance.now()
  window.requestAnimationFrame = (fn) => queue.push(fn)
  document.querySelector('#runner').click()
  window.tagChain.angle = 1e-6
  window.advanceFrame = (ms) => {
    now += ms
    queue.splice(0).forEach((fn) => fn(now))
    return window.tagChain.stats.tick
  }
})
await page.waitForSelector('aside', { state: 'attached' })
const frame = (ms) => page.evaluate((ms) => window.advanceFrame(ms), ms)
let tick = await frame(0)
for (let n = 0; n < 200 && tick === 0; n++) tick = await frame(0)
let next = 0
for (const step of plan) {
  while (tick < step.tick) {
    while (next < inputs.length && inputs[next][0] < tick) next++
    for (; next < inputs.length && inputs[next][0] === tick; next++)
      await page.keyboard.press(inputs[next][1] === 'L' ? 'ArrowLeft' : 'ArrowRight')
    tick = await frame(1000 / 120)
  }
  await page.evaluate(() => (window.tagChain.paused = true))
  for (const [name, angle] of Object.entries(step.shots)) {
    await page.evaluate((x) => (window.tagChain.angle = x), angle)
    await frame(16)
    await frame(16)
    await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 82 })
    console.log(name, 'tick', tick)
  }
  await page.evaluate(() => Object.assign(window.tagChain, { paused: false, angle: 1e-6 }))
}
console.log('errors', errors)
await browser.close()
await server.close()
