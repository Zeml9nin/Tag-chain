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
const { pose } = await vite.ssrLoadModule('/src/world.ts')
await vite.close()
const items = course(seed)
const a = actor(c.lead)
const inputs = []
const zs = []
const lanes = []
for (let t = 0; t < limit; t++) {
  const actions = steer(a, 'runner', items, t + 1)
  for (const x of actions) inputs.push([t, x])
  advance(a, 'runner', actions, items, () => {}, t + 1)
  zs[t + 1] = a.z
  lanes[t + 1] = a.lane
}
/** First tick at which the runner is `before` metres short of an item. */
const reach = (item, before) => zs.findIndex((z) => z >= item.z - before)
const helped = items.filter((i) => i.strike !== undefined)
const strikes = helped.map((i) => ({ id: i.helper.id, tick: i.strike, officer: i.obstacle.id }))
const g = helped.find((i) => ['scarf', 'beret'].includes(i.helper.id))
const w = helped.find((i) => ['trench', 'puffer'].includes(i.helper.id))
const granny = { tick: g.strike, near: reach(g, 4.5) }
const woman = { tick: w.strike, near: reach(w, 4.5) }
// Orbit angle that puts the camera on the far side of the runner from a person at lateral offset dx, slightly behind.
const facing = (dx) => ((dx > 0 ? 300 : 60) * Math.PI) / 180
// Pavement walkers, same formula as src/crowd.ts.
const walkers = (t) =>
  [-1, 1].flatMap((side) =>
    [0, 1, 2, 3].map((n) => {
      const along = n * 15 + side * (t / c.hz) * 1.08 + side * 4
      return { side, id: ['scarf', 'beret', 'trench', 'puffer'][(n + side + 1) % 4], pos: along + 60 * Math.ceil((zs[t] - 8 - along) / 60) }
    }),
  )
const besideWalker = (ids, after) => {
  for (let t = after; t < limit - 60; t++) {
    const w = walkers(t).find((w) => ids.includes(w.id) && Math.abs(w.pos - (zs[t] + 2.2)) < 0.3)
    if (w) return { tick: t, angle: ((w.side > 0 ? 270 : 90) * Math.PI) / 180 }
  }
}
const besideOfficer = (id, after) => {
  for (let t = after; t < limit - 60; t++) {
    const o = items.find((i) => i.obstacle.id === id && Math.abs(i.z - (zs[t] + 1.4)) < 0.2)
    if (!o) continue
    const p = pose(o, t)
    if (!p.open && Math.abs(p.lane - lanes[t]) === 1) return { tick: t, angle: facing((p.lane - lanes[t]) * c.lane) }
  }
}
const at = (spot, name) => spot && { tick: spot.tick, shots: { [name]: spot.angle } }
const plan = [
  { tick: granny.tick - 40, shots: { 'v2-officers-behind': 1e-6 } },
  { tick: granny.tick + 30, shots: { 'v2-granny-swing-behind': 1e-6 } },
  { tick: woman.tick + 30, shots: { 'v2-woman-swing-behind': 1e-6 } },
  at(besideOfficer('leather', 60), 'v2-officer-leather-orbit'),
  at(besideOfficer('cap', 60), 'v2-officer-cap-orbit'),
  at(besideOfficer('navy', 60), 'v2-officer-navy-orbit'),
  at(besideWalker(['scarf'], 60), 'v2-granny-scarf-orbit'),
  at(besideWalker(['beret'], 60), 'v2-granny-beret-orbit'),
  at(besideWalker(['trench'], 60), 'v2-woman-trench-orbit'),
  at(besideWalker(['puffer'], 60), 'v2-woman-puffer-orbit'),
].filter(Boolean).sort((p, q) => p.tick - q.tick)
console.log({ seed, strikes, granny, woman, plan: plan.map((p) => [p.tick, Object.keys(p.shots)]) })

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
  for (let guard = 0; tick < step.tick; guard++) {
    if (guard > 20000) throw Error('run ended before tick ' + step.tick)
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
