// Playwright controls frame delivery only. The game chooses the trigger, angle and simulation rate.
// Usage: node tools/orbit.mjs [outDir]. Only the runner's camera orbits (rules 5). Timings follow config.camera:
// a full turn in 4 s of real time at 0.15 of the run's speed.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ preview: { port: 4319, strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const out = process.argv[2] ?? '../docs/v3'
// config.camera.duration in ms and config.camera.slow.
const turn = 4000,
  slow = 0.15
mkdirSync(out, { recursive: true })
try {
  for (const role of ['runner']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 }, locale: 'uk-UA' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0] + '?tier=medium&debug')
    await page.waitForFunction(() => window.tagChain?.stats.tier === 'medium', null, { timeout: 60000 })
    await page.evaluate((role) => {
      const queue = []
      let now = performance.now()
      window.requestAnimationFrame = (fn) => queue.push(fn)
      document.querySelector('#' + role).click()
      window.advanceFrame = (ms) => {
        now += ms
        queue.splice(0).forEach((fn) => fn(now))
        const { tick, active, angle, scale, calls } = window.tagChain.stats
        return { tick, active, degrees: (angle * 180) / Math.PI, scale, calls }
      }
    }, role)
    await page.waitForSelector('aside', { state: 'attached' })
    const frame = (ms) => page.evaluate((ms) => window.advanceFrame(ms), ms)
    const rows = []
    let start
    for (let n = 0; n < 500; n++) {
      start = await frame(80)
      if (start.active) break
    }
    assert(start.active)
    rows.push({ ms: 0, ...start })
    const save = (angle) => page.screenshot({ path: out + '/'+role+'-orbit-' + angle + '.png' })
    await save(0)
    // Invert smoothstep to land exactly on the three quarter-turns.
    let last = 0
    for (const ms of [
      ...Array.from({ length: 48 }, (_, i) => ((i + 1) * turn) / 48),
      (522.162915732 * turn) / 1600,
      (1077.837084268 * turn) / 1600,
      turn + 1,
    ].sort((a, b) => a - b)) {
      const r = await frame(ms - last)
      last = ms
      rows.push({ ms, ...r })
      if ([90, 180, 270].some((a) => Math.abs(a - r.degrees) < 0.01))
        await save(Math.round(r.degrees))
    }
    assert(rows.some((r) => r.degrees === 360 && r.scale > 0.9))
    assert(rows.some((r) => Math.abs(r.scale - slow) < 1e-9))
    assert(!rows.at(-1).active)
    // Run time spent in the turn: under a third of its real time (was under 45 ticks of a 1.6 s turn).
    assert(rows.at(-1).tick - start.tick < (turn / 1000) * 60 * 0.3)
    assert.deepEqual(errors, [])
    const fields = Object.keys(rows[0])
    writeFileSync(
      out + '/' + role + '.csv',
      [
        fields.join(','),
        ...rows.map((r) => fields.map((k) => (typeof r[k] === 'number' ? +r[k].toFixed(5) : r[k])).join(',')),
      ].join('\n') + '\n',
    )
    console.log(
      role,
      start.tick,
      rows.at(-1).tick,
      Math.max(...rows.map((r) => r.degrees)),
      Math.max(...rows.map((r) => r.calls)),
    )
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
