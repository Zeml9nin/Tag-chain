# Street pixel cost · round two · PR #31
Runner and chaser quality takes priority. No edits to character or vehicle assets, shaders, poses, simulation or recordings in this round.
## Phone check after this revision is deployed
[Bench](https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium&view=run&bench) · [Run at 1.25×](https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium&view=run&dpr=1.25&auto=0)
Deployment is separate. Identify this version by the AA sample count, repeated whole rows and lack of a reflection row. Wait for one reload and the screenshot prompt.
Repeat on a cool phone with &order=reverse to invert context order. Use &probe for ground filtering, shade and grade isolation. Use &aa=0 on the run link to compare outlines.
The earlier phone runs reversed the ranking of full vs flat ground (38 vs 173, then 123 vs 10 slow frames out of 240). No reliable performance conclusion from those rows.
## Measurements and decisions
A short instrumented browser run saw 13 active programs on whole, 12 on flat road and 13 on flat walls. Old swaps linked new programs and motion depended on elapsed time. The exact phone slowdown cause is unknown.
The new bench repeats identical animation frames, precompiles swaps and restarts the warmup if program count changes. A shortened browser smoke test completed both contexts, with 26 calls per stage and no new links in the sampled intervals. Its frame times are not performance evidence.
Each real row warms up for 40 frames and measures 240. C/P is peak calls / cached programs. Drift above 20 slow frames triggers an unstable warning. Low battery is flagged when available.
Provisional native MSAA protects outlines. The phone must confirm sample count and visual quality. Browser defaults cannot force 2 samples without a separate presentation path. See decision.md.
Two early windows, then at most one late drop after 30 slow frames in 90. Photo tiers stay at or above 1.25× when the screen allows.
Sunlight alone uses a 1 MiB R8 bake. Dry ground retains albedo texture and cool shade. Shop walls now face the street and suppress reversed backs. The previous fixed car shot already showed two readable signs.
## Fragment source proxy · tools/street-cost.mjs · 37f35ec → this revision
| Material | Reads | Approximate arithmetic |
|---|---:|---:|
| Asphalt | 2 → 2 | 74 → 56 |
| Paving | 2 → 2 | 79 → 61 |
| Facades | 1 → 1 | 50 → 50 |
## Verification
Clean install, type check, Vitest 171/171, build and budgets passed with vehicle proportions, the street crowd, the music follow-ups, tile lighting on every route type ([routes-light-report.md](routes-light-report.md)) and rules 6 (`city-6`, see [decision](../rules6/decision.md); 8 tests added in `tests/rules6.test.ts`, 2 changed in `tests/rules5.test.ts`, 1 in `tests/vehicles-feedback.test.ts`) merged. No budget or timeout changed.
Van ambush (`fix/van-ambush`, `tests/van-ambush.test.ts` added, none changed): officers running from the van were cut by their post's distance (lite 31 m, medium 39 m, max 67 m; posts lie 8 to 43 m past the van), so lite and medium never drew the run-out, and the call shifted its arguments by one (stride as arm reach, heading as stride, seed as heading). They are now drawn while the van is (95 m), in the near batch or the matched far figure (also when the full near batch refuses an officer, instead of the block figure) ([run-out](van/medium-3-run-out.jpg), [before](van/before-medium-3-run-out.jpg), [last officer near](van/max-5-last-to-post-near.jpg), [before](van/before-max-5-last-to-post-near.jpg)). The doors still open 4.6 s (50.6 m) before the runner reaches the van: the run-out is small and fogged at that distance, a timing for a new set is proposed, not applied.
City-6 content (`feat/city6-content`, see the [decision addendum](../rules6/decision.md)): the three underground variants join city-6 (crossing weight 4). No two bends meet, and a type with stairs never meets another type with stairs or a crossing (the max scene and lite crossing triangle budgets). On rules 6 the stairs slow both roles in all four types with stairs. The van doors open 35 m ahead, and officers run at 10 m/s to posts 6 m apart. On max, cross cars within 12 m of the path are always drawn, and far cross cars share six slots with kerb cars instead of eight. Entering a crossing went over 100,000 scene triangles, already on the base. Now the max scene peak is 98,028. Captures are in [rules6/city6](../rules6/city6/). Tests: 5 added in `tests/city6.test.ts` and 1 in `tests/rules6.test.ts` (the city-6 digest). Changed: the city-6 weights in `tests/rules6.test.ts`, released sets only in `tests/underground.test.ts`, and city-6 vans added in `tests/van-ambush.test.ts`.
Heroes in the real game (medium, max): `src/visual/hero.ts`, `tests/hero.test.ts` (2 tests added, none changed). Retained growth after warmup 719.6 / 942.7 / 980.2 KB of 1024 (Lite / Medium / Max, SwiftShader): close to the limit. Phone check of the game itself is not done.
Music (`src/audio/`, 8 tests added in `tests/music.test.ts`): seven CC0 pieces, sources and licences in `game/ASSETS.md`; its duplicate-id check now uses the id `movin-on` because the placeholder id it used was removed. Retained growth with music 570.0 / 437.0 / 570.6 KB, medium package 2916.9 of 3072 KB (SwiftShader run). Sound quality is not verified: it needs the owner's ears on a phone.
Music follow-ups (`feat/music-followups`, 4 tests added in `tests/music.test.ts`, none changed): a sound button on the run screen (same `tag-chain.music` setting as the menu switch) and two public-domain piano pieces for the chase, cut and looped with `Piece.loop` ([capture](../music/run-sound-button.jpg)). Retained growth 511.7 / 331.6 / 730.2 KB, medium package 2919.7 of 3072 KB (SwiftShader run).
Retained growth (`fix/retained-growth`, 2 tests added in `tests/music.test.ts`, none changed): heap snapshots at runs 5, 10, 50 and 80 show no game object that grows run after run. The music player kept every parsed piece it had played (about 0.65 MB of note objects by run 5 with seven pieces heard; the last two landed after run 5); it now keeps the files' bytes and only the piece last cued (`src/audio/player.ts`). The rest of the figure is the browser's: script code compiled as runs repeat (about 370 KB between runs 5 and 50, levelling off after about 150 runs), performance timeline buffers (about 100 KB, capped) and the Blink heap reading after one forced collection, which jumps by 0.15 to 0.6 MB while the last run is still being torn down or while notes are scheduled (reproduced on a blank page with a few oscillator notes). Retained growth over five gate runs 387.2-671.6 / 182.9-603.4 / 220.3-871.8 KB (Lite / Medium / Max, SwiftShader). No budget, limit or timeout changed.
Changed the combined street shader test to check dry sunlight and actor vertex sampling. Retired the water channel assertion.
Changed the preview governor test to check late windows and the clarity floor. The continuous governor test remains.
Added the four-orientation wall winding and U direction test.
Added paired control, reverse order and instability threshold tests.
Reviewed 25 [captures](slice/) from tools/shots.mjs at 390 × 780, screen DPR 2, seed 3. No visible puddles. Contact patches, haze, uniform and cap remain.
| Run view | Calls / cap | Triangles / cap | Peak captured | Package KB / cap |
|---|---:|---:|---:|---:|
| Lite | 21 / 30 | 9503 / 15000 | 9503 | 162.7 / 1024 |
| Medium | 23 / 80 | 41370 / 60000 | 41390 | 2914.4 / 3072 |
| Max | 25 / 150 | 70036 / 150000 | 70056 | 2914.4 / 12288 |
Prior Max retained growth on 37f35ec was 1193.1 KB locally, 686 KB in CI and 811.1 KB in review against 1024 KB. The first result was not reproduced.
[CI f797351](https://github.com/trionis-dev/Tag-chain/actions/runs/49153102515) passed both jobs. Growth after GC (runs 5 to 50) was 528.3 / 632.5 / 655.7 KB for Lite / Medium / Max.
Local npm run budget exited 1. Growth was 647.6 / 1071.9 / 755.3 KB. Medium exceeded 1024 KB by 47.9 KB. The cause is unverified. These runs exercise ordinary gameplay without the look-dev module.
SwiftShader p95 ms (informational) was 16.9 / 33.3 / 50.7 in CI and 125.6 / 399 / 385.4 locally. Image, privacy and report checks passed.
Unverified until phone review: sustained 60 fps at 1.25×, heat, edge quality, readability across all angles and final AA choice. No merge.
Limit changed on the owner's word: Medium scene triangles 45000 -> 60000 (phone load ladder: 60 fps holds at 60,224 triangles, 84 slow frames of 300 at 88,486); see decision.md.
