// Fixed 500-course sample. Isolate road difficulty from the opposing player's decisions.
// Cash rule: each course holds 2 to 4 bundles; the mean over the sample must stay at or below $1,000 per
// 120 s of running (that is, mean cash per 40 s run <= $333), no course above 4 bundles.
import { createServer } from 'vite'
const vite = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const { actor, advance, course } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer } = await vite.ssrLoadModule('/src/bot.ts')
  const { config: c, limit } = await vite.ssrLoadModule('/src/config.ts')
  const n = 500
  const rows = []
  for (let seed = 0; seed < n; seed++) {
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
    rows.push({ seed, bundles: items.filter((i) => i.obstacle.kind === 'cash').length, cleanHits, hits, earned: clean.wallet })
  }
  const summary = (values) => {
    values.sort((a, b) => a - b)
    return { min: values[0], median: values[values.length >> 1], max: values[values.length - 1], mean: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(3) }
  }
  const histogram = {}
  for (const r of rows) histogram[r.bundles] = (histogram[r.bundles] ?? 0) + 1
  const meanCash = rows.reduce((a, r) => a + r.bundles * c.bundle, 0) / n
  // First run on which a perfect, non-spending runner can afford the first bribe.
  const firstRun = (earn) => {
    let wallet = 0
    for (let run = 1; run <= 20; run++) if ((wallet += earn(run)) >= c.bribe) return run
    return Infinity
  }
  const share = (runs, list) => Object.fromEntries(runs.map((k) => [k, +(list.filter((x) => x === k).length / list.length).toFixed(3)]))
  // A: the same course repeated. B: each run on the next course of the sample (seed, seed+1, ...).
  const same = rows.map((r) => firstRun(() => r.earned))
  const chain = rows.map((r, i) => firstRun((run) => rows[(i + run - 1) % n].earned))
  console.log({
    seeds: n,
    bundles: summary(rows.map((r) => r.bundles)),
    histogram,
    meanCashPerRun: meanCash,
    meanSecondsPer1000: +((c.bribe / meanCash) * c.seconds).toFixed(1),
    firstBribeAfterRuns_sameCourse: share([2, 3, 4, 5, 6], same),
    firstBribeAfterRuns_nextCourses: share([2, 3, 4, 5, 6], chain),
    cleanHits: rows.reduce((a, r) => a + r.cleanHits, 0),
    cleanMissedCash: rows.filter((r) => r.earned !== r.bundles * c.bundle).length,
    idleHitShare: rows.filter((r) => r.hits > 0).length / n,
    idleHits: summary(rows.map((r) => r.hits)),
  })
  if (process.argv.includes('--all')) console.table(rows)
} finally {
  await vite.close()
}
