// Offline cache check (docs/visual/offline/decision.md). Usage: PORT=4321 node tools/offline.mjs [tier] (default medium)
// Builds the game twice into a temporary folder (build a and build b, which differ by one marker line in the entry,
// so every hash, the page and the worker change), serves it below /Tag-chain/ like GitHub Pages (max-age=600 on
// every file, sw.js included) and drives one phone-sized Chromium context:
//   (a) first visit online: menu, then a run;
//   (b) server stopped and the context offline: reload, menu and a run, listing every failed request;
//   (c) build b deployed, back online: one load must run build b, its worker must take over and build a's cache must go.
// The server delays each answer by LATENCY ms (default 150) plus its size at RATE KB/s (default 1000), a rough mobile
// link; LATENCY=0 RATE=0 serves at localhost speed. Loading times are wall clock in headless software rendering (SwiftShader) on localhost, not a phone.
// Needs Playwright with Chromium (not a project dependency). No ?debug here: the worker stays out of ?debug pages.
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const tier = process.argv[2] ?? 'medium'
const port = Number(process.env.PORT ?? 4321)
const latency = Number(process.env.LATENCY ?? 150)
const rate = Number(process.env.RATE ?? 1000)
const temp = mkdtempSync(join(tmpdir(), 'offline-'))
const { chromium } = createRequire(import.meta.url)('playwright')

for (const name of ['a', 'b']) {
  const mark = { name: 'mark', transform: (code, id) => (id.endsWith('/src/main.ts') ? code + `;window.__build=${JSON.stringify(name)};` : undefined) }
  await build({ root, logLevel: 'warn', plugins: [mark], build: { outDir: join(temp, name), emptyOutDir: true } })
}
const id = (name) => readFileSync(join(temp, name, 'sw.js'), 'utf8').match(/id:"([0-9a-f]+)"/)[1]
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.avif': 'image/avif', '.json': 'application/json' }
let site = 'a'
let served = 0
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (!path.startsWith('/Tag-chain/')) return res.writeHead(404).end()
  let file = join(temp, site, path.slice('/Tag-chain/'.length) || 'index.html')
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html')
    const body = readFileSync(file)
    served++
    const send = () => res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body)
    setTimeout(send, latency + (rate ? body.length / rate / 1.024 : 0))
  } catch {
    res.writeHead(404).end()
  }
})
const listen = () => new Promise((r) => server.listen(port, '127.0.0.1', r))
const stop = () => new Promise((r) => (server.closeAllConnections(), server.close(r)))
await listen()
const base = `http://127.0.0.1:${port}/Tag-chain/`

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const context = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, locale: 'en-GB', hasTouch: true, isMobile: true })
const page = await context.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
const failed = []
page.on('requestfailed', (r) => failed.push(r.url().replace(base, '') + ' ' + (r.failure()?.errorText ?? '')))
page.on('response', (r) => r.status() >= 400 && failed.push(r.url().replace(base, '') + ' ' + r.status()))

/** Open the page (or reload it), wait for the menu, start a runner run and wait for its HUD. Wall-clock ms. */
async function visit(go) {
  const t0 = Date.now()
  await go()
  await page.waitForSelector('#runner', { timeout: 120000 })
  const menu = Date.now() - t0
  const t1 = Date.now()
  await page.evaluate(() => document.querySelector('#runner').click())
  await page.waitForSelector('aside', { timeout: 120000 })
  const run = Date.now() - t1
  return { menu, run, build: await page.evaluate(() => window.__build) }
}
const state = () =>
  page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration()
    const keys = await caches.keys()
    const sizes = {}
    for (const k of keys) sizes[k] = (await (await caches.open(k)).keys()).length
    return { controlled: !!navigator.serviceWorker.controller, active: r?.active?.state, waiting: !!r?.waiting, caches: sizes }
  })
/** Wait until the cache count stops changing for 2 s (the worker copies what the page already loaded). */
async function settle() {
  let last = '',
    same = 0
  for (let i = 0; i < 60 && same < 4; i++) {
    await page.waitForTimeout(500)
    const now = JSON.stringify(await state())
    same = now === last ? same + 1 : 0
    last = now
  }
  return JSON.parse(last)
}

console.log(`Offline cache check, tier ${tier}, builds a=${id('a')} b=${id('b')}. Times: SwiftShader, headless, localhost with ${latency} ms + ${rate || 'unlimited'} KB/s per answer, not a phone.`)
const registered = (p = page) => p.evaluate(async () => ({ worker: !!(await navigator.serviceWorker.getRegistration()), caches: (await caches.keys()).length }))
// A separate context, so this load does not warm the HTTP cache of the timed first visit.
const other = await browser.newContext({ viewport: { width: 390, height: 780 } })
const tool = await other.newPage()
await tool.goto(base + '?debug&tier=lite')
await tool.waitForSelector('#runner', { timeout: 120000 })
await tool.waitForTimeout(2000)
const debugPage = await registered(tool)
await other.close()
console.log('?debug page registers nothing:', JSON.stringify(debugPage))
const a = await visit(() => page.goto(base + '?tier=' + tier))
const afterA = await settle()
console.log('(a) first visit online:', JSON.stringify(a), 'requests served', served, 'worker', JSON.stringify(afterA))

failed.length = 0
served = 0
await stop()
await context.setOffline(true)
const b = await visit(() => page.reload())
await page.waitForTimeout(3000)
console.log('(b) second visit, server stopped and offline:', JSON.stringify(b), 'requests served', served, 'online', await page.evaluate(() => navigator.onLine))
console.log('(b) failed requests:', failed.length ? failed : 'none')
const bFailed = failed.length

failed.length = 0
served = 0
site = 'b'
await listen()
await context.setOffline(false)
const c = await visit(() => page.goto(base + '?tier=' + tier))
const afterC = await settle()
console.log('(c) after deploying build b, online:', JSON.stringify(c), 'requests served', served, 'worker', JSON.stringify(afterC))
const ok = c.build === 'b' && Object.keys(afterC.caches).join() === 'tag-chain-' + id('b')
console.log('(c) new build served:', c.build === 'b' ? 'yes' : 'NO', '; old cache tag-chain-' + id('a'), id('a') in afterC.caches || ('tag-chain-' + id('a')) in afterC.caches ? 'STILL THERE' : 'deleted')
await stop()
await context.setOffline(true)
const d = await visit(() => page.reload())
console.log('(c) build b offline afterwards:', JSON.stringify(d), 'failed requests:', failed.length ? failed : 'none')
const offlineFailed = failed.length

failed.length = 0
await listen()
await context.setOffline(false)
await page.goto(base + '?nosw')
await page.waitForSelector('#runner', { timeout: 120000 })
await page.waitForTimeout(2000)
const killed = await registered()
console.log('?nosw kill switch, worker and caches left:', JSON.stringify(killed))
await stop()
await browser.close()
rmSync(temp, { recursive: true, force: true })
const pass = !bFailed && !offlineFailed && !debugPage.worker && !debugPage.caches && b.build === 'a' && ok && d.build === 'b' && !killed.worker && !killed.caches
console.log(pass ? 'PASS' : 'FAIL')
process.exit(pass ? 0 : 1)
