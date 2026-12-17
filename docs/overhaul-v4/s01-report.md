# S1 report: medium heroes 1024/512 plus truthful budget

Branch `v4/s1-medium-heroes`, gate head 1fb3d7f. Rollback point: main 77a6928.

What changed
- Medium loads half-size hero atlases (`mh-{runner,chaser}-1k.webp`, `_n-512.webp`, downscaled from the shipped atlases by `tools/make-humans.mjs --medium`, no metadata); max keeps 2048/1024; lite unchanged. Old shipped files byte-identical.
- `visual/mh.ts`: `humanFiles(name, tier)`, cache key name+tier, mesh fetched once per name. `visual/hero.ts`: `prefetchHeroes(tier?)`.
- `tools/budget.mjs`: per-tier `loads` list, `gpuBytes(file)`, real GPU and CPU-held sums, F16 requested-image cross-check in the Chromium pass, a listed image with no file in dist now fails.
- `game/ASSETS.md`: rows for the four new files.

Gate as printed (local, head 1fb3d7f): tsc clean; `Test Files 37 passed (37)`, `Tests 264 passed (264)`; `built in 1.75s`; `Image hygiene passes`; `Privacy gate passes: 50 commits, 1063 tracked files.`; static budget `All budgets pass.`
Full browser budget (`npm run check:budget`, Chromium + SwiftShader, on cb887e7 before the last two small commits): exit 0; only SwiftShader p95 rows over (medium 51.5 ms, max 102.5 ms; informational, not a phone).

Tests: added `src/visual/mh.test.ts` (3). Changed tests: none.

Budget rows (old, new, why; all measured, set city-8 as built)
- Decoded texture memory, medium (limit 64 MiB unchanged): 38246.7 KB -> 45056.0 KB (44.00 MiB). Now counts the real medium load (heroes in, never-loaded files out).
- NEW row "Decoded texture memory, max (real)", limit 112 MiB (the value the old gate reported for max; measurement correction): 86698.7 KB.
- `medium textures` (192 MiB unchanged): 114705.3 -> 45056.0 KB; `max textures` (512 MiB unchanged): 114705.3 -> 86698.7 KB. Input is now the real per-tier sum.
- `medium package` (3072 KB unchanged): 2943.7 -> 2104.0 KB. Input change not listed in plan.md: the row now counts the hero files medium really requests (1k/512 + meshes) instead of every hero file; max package unchanged at 2943.7 KB (all files).
- Max-tier characters transferred 1795.8 -> 1986.7 KB; whole site 4035.8 -> 4228.3 KB (four new files).
- estimated JS+GPU (limits unchanged; input now heap + real GPU + CPU-held): lite 46172.8 -> 46113.3, medium 128274.7 -> 130902.4, max 134331.7 -> 209754.1 KB.
- Info row "Worst case, all shipped": 129724.0 KB (not enforced).
- F16 (measured): medium requested only `mh-*-1k` / `_n-512` hero files, max the 2048/1024 ones, lite none; 0 missing and 0 never-requested on each tier.

Assumptions
- Real medium texture memory before S1 was about 84 MiB (estimate from pixel sizes; the old gate did not count it), so about -40 MiB on medium (estimate vs measured 44.00).
- KTX2 header parser skipped (only needed if M4 lands).

Not verified
- Captures `docs/overhaul-v4/s1/*.jpg` are real lookdev-slice captures on medium (SwiftShader), not face close-ups; mean pixel difference before/after 0.32/255. Face softness and atlas bleed on a phone are for the owner to judge.
- Review notes carried to S2 (same files): `prefetchHeroes(tier)` at the render call site; drop the other tier's hero cache entry on a tier switch.
- Phone frame time and phone memory: not measured.
