# Overhaul v4 baseline (BASELINE-BUDGET)

Measured on main 6c4c870 (+ docs-only commit dd70294), this build box, set city-8 as built. Browser rows: headless Chromium, SwiftShader (not a phone).

Gate as printed: `tsc --noEmit` clean; Vitest `Test Files 36 passed (36)`, `Tests 261 passed (261)`; build OK; `Image hygiene passes`; `Privacy gate passes: 50 commits, 1053 tracked files.`; static budget `All budgets pass.`; `npm run check:budget` exit 0 (only SwiftShader p95 rows over, informational).

| Row (measured) | lite | medium | max | limit |
|---|---|---|---|---|
| Decoded texture memory, medium tier (old gate reading, misses heroes) | - | 38246.7 KB | - | 65536 KB |
| `<tier> textures` (old gate, same sum for medium and max) | 1024.0 KB | 114705.3 KB | 114705.3 KB | 64 / 192 / 512 MiB |
| package | 192.0 KB | 2943.7 KB | 2943.7 KB | 1024 / 3072 / 12288 KB |
| Critical path (gzip) | 192.0 KB | | | 220 KB |
| Whole published site | 4035.8 KB | | | 10240 KB |
| scene calls | 13 | 29 | 30 | 120 |
| scene triangles | 13516 | 51988 | 94448 | 100000 |
| live textures | 7 | 30 | 32 | 32 |
| live geometries | 14 | 39 | 41 | 64 |
| estimated JS+GPU | 46172.8 KB | 128274.7 KB | 134331.7 KB | 150 / 256 / 640 MiB |
| retained growth after warmup (run 10 to 50) | 343.4 KB | 453.5 KB | 389.3 KB | 1024 KB |
| residual canvases | 0 | 0 | 0 | 0 |
| p95 frame time, SwiftShader (informational) | 17.2 ms | 49.0 ms | 124.7 ms | 16.7 ms |

Notes
- The old texture rows do not count what a tier really loads (plan S1 corrects this); the real baseline per tier is therefore only known after S1 (see s01-report.md).
- Tight margins to respect in graphics steps: max live textures 32/32, max scene triangles 94448/100000, medium live textures 30/32.
- Name clash: draft PR #41 (feat/fight-foundation) also uses city-9, rules 9 and recording v4. Decision: overhaul v4 takes these names as written in plan.md; #41 is a draft and would be renumbered later.
- TASK.md was brought over with two model-name mentions removed (privacy rule); otherwise the folder is as on origin/overhaul-v4 6a11b1b.
- Full log of the browser run is not committed (box-local /tmp/tc/base-budget.log).
