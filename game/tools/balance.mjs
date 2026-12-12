// Fixed 200-course sample. Isolate road difficulty from the opposing player's decisions.
import { createServer } from 'vite'
const vite = await createServer({ optimizeDeps: {noDiscovery:true,include:[]}, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const { actor, advance, course } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer } = await vite.ssrLoadModule('/src/bot.ts')
  const { config: c, limit } = await vite.ssrLoadModule('/src/config.ts')
  const rows = []
  for (let seed = 0; seed < 200; seed++) {
    const items = course(seed)
    const clean = actor(c.lead),
      idle = actor(c.lead)
    let hits = 0,
      cleanHits = 0
    for (let t = 1; t <= limit; t++) {
      advance(clean, 'runner', steer(clean, 'runner', items, t), items, () => {}, t)
      advance(idle, 'runner', [], items, () => {}, t)
      if (idle.hit === c.hitTicks) hits++
      if (clean.hit === c.hitTicks) cleanHits++
    }
    rows.push({
      seed,
      bundles: items.filter((i) => i.obstacle.kind === 'cash').length,
      cleanHits,
      hits,
      earned: clean.wallet,
    })
  }
  const summary = (values) => {
    values.sort((a, b) => a - b)
    return { min: values[0], median: (values[99] + values[100]) / 2, max: values[199] }
  }
  const affordable = [1, 2, 3, 4].map((n) => rows.filter((r) => r.earned * n >= c.bribe).length / rows.length)
  console.log({
    seeds: rows.length,
    bundles: summary(rows.map((r) => r.bundles)),
    affordableAfterFullRuns: affordable,
    cleanHits: rows.reduce((a, r) => a + r.cleanHits, 0),
    idleHitShare: rows.filter((r) => r.hits > 0).length / rows.length,
    idleHits: summary(rows.map((r) => r.hits)),
  })
  if (process.argv.includes('--all')) console.table(rows)
} finally {
  await vite.close()
}
