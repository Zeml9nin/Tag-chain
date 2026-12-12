// Lineup screenshots of the cast: node tools/cast/shots.mjs <outDir>
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../../docs/v2'))
mkdirSync(out, { recursive: true })
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await createServer({ root: join(here, '../..'), server: { port: 4320, strictPort: true }, logLevel: 'warn' })
await server.listen()
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1400, height: 520 }, deviceScaleFactor: 2 })
page.on('pageerror', (e) => console.error('pageerror', e.message))
page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
for (const [name, query] of Object.entries(JSON.parse(process.argv[3] ?? '{"cast-front":"yaw=0","cast-back":"yaw=180","cast-side":"yaw=60&swing=0.7"}'))) {
  await page.goto(`http://localhost:4320/Tag-chain/tools/cast/index.html?${query}`)
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 })
  await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 84 })
  console.log(join(out, name + '.jpg'))
}
await browser.close()
await server.close()
