# Gameplay v2
40 seconds keeps a clean chase possible at 35.7 s with a 0.15 m/s closing speed. Both opening roles can win by steering and lose when idle.
Officers lean for 0.45 s. A pedestrian clears a lane for 3 s, benefiting the chaser too. Both tiers share the same schedule.
A touch transfers $1,000 if affordable, then doubles the price. Immunity lasts 2 s and the chaser loses 1.5 s of ground.
The local wallet persists. Both authors supply their own starting balance. A Chromium run started at $1,000, ended at $200 and the next chaser started at $200. Legacy storage was unchanged.

## Camera
Chromium on 71958c4 showed no turn for a normal gap change. A catch reached 180° and 0.25× at 0.5 s only for the runner with motion enabled.
The old chaser never subscribed. Emulating OS reduced motion silently checked the setting. The other triggers required a special clearance or unusual gap change.
Both roles now see a 1.6 s orbit for close passes, help, payments and results. The menu explains reduced motion.
Playwright drove frame timestamps without setting the angle. Both roles reached 360° and 0.25×, advancing 33 simulation ticks.
[Runner](runner.csv) · [Chaser](chaser.csv) · [0°](orbit-0.png) · [90°](orbit-90.png) · [180°](orbit-180.png) · [270°](orbit-270.png)

## Verification
Clean npm install from lockfile, strict type check, 31 tests, production build, budget, balance and orbit scripts passed.
200 seeds, minimum/median/maximum 3/3/3 bundles (before the fixes below). Perfect steering had zero hits. Idle players were hit on 100% of courses, 5/10/16 hits.
With full clean runs and no spending, 0% could pay after one, two or three runs and 100% after four.
Critical gzip 132.9 KiB, new WebP 63.1 KiB, published site 1,388.7 KiB. Medium budget sample 43 calls and 19,966 triangles. Orbit samples peaked at 47 calls.
New tests cover 50 input round trips, 500 cash caps, 200 clean routes, both roles, stun, payment, immunity, storage and camera events.

## Changed tests
- Determinism uses each recording's starting balance.
- Untouched timeout now checks 2,400 ticks.
- Migration accepts v2 and rejects unsupported versions.
- Clearance now requires a lane change and emits a near miss.
- Four orbit cases cover near misses, two helper types and payment with both roles, new timing and cooldown. A separate test checks results.
- F-06 uses lane steering for the city-independent path.
- F-03c rejects v3 as the future version.
- F-09 tests corrupt data under the v2 key.
- F-07 uses an officer for the same crossing setback.

## Assumptions and limits
Final results finish an active turn or bypass the ordinary five-second cooldown. Both roles share one device wallet.
The cash rate applies to pickups. Transfers are separate. Version 1 archives and historical reports remain intact.
Headless SwiftShader is not a physical phone. Mobile 60 fps remains unverified. Vite warned about the main chunk size.

## Fixes before merge
Three owner requests; all other rules (bribe, wallet, officers, helpers, orbit, recording format v2, determinism) are unchanged.

### 1. Cash varies per course
Each course now holds 2, 3 or 4 bundles (weights 20/60/20 %, `config.cash`), one per jittered time slot between 3 s and 38 s, so spacing is irregular and at least 3.5 s. Bundles stay in a safe lane: an officer row that would stand within 6 m of a bundle moves 7 m to the nearer side of it (the old rule always moved it back, which no longer kept fixed bundles clear). The count uses a mixed copy of the seed because the first draw of the course LCG barely moves between nearby seeds (every course had come out with 3).

**How the pacing rule is measured now.** It is no longer a cap at every prefix of every course (4 bundles in 40 s is faster than $1,000 per 120 s). The rule is an average: over 500 seeds the mean cash per 40 s run must be at most $333 (that is $1,000 per 120 s), with no course above 4 bundles and none below 2. Test: `varies cash 2 to 4 per course, mean at most $1,000 per 120 s of running, over 500 courses`.

`npm run balance`, 500 seeds:

| | Value |
|---|---|
| Bundles per course (2 / 3 / 4) | 102 / 286 / 112 (20.4 / 57.2 / 22.4 %) |
| Min / median / max / mean | 2 / 3 / 4 / 3.02 |
| Mean cash per run | $302, so $1,000 per 132.5 s of running |
| Perfect bot, misses or hits | 0 cash missed, 0 hits |
| Idle player hit | 100 % of courses, 3 / 11 / 19 hits |

First bribe ($1,000) affordable by a perfect runner who spends nothing:

| After run | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Same course repeated | 0 % | 22.4 % | 57.2 % | 20.4 % | 0 % |
| Each run on the next course | 0 % | 38.0 % | 57.0 % | 5.0 % | 0 % |

So usually on the 4th run, at best on the 3rd, never on the 2nd.

**Stored recordings.** Recordings stay format v2 and gain `course: 2` (course generator revision, `courseRevision` in `world.ts`). A stored v2 recording without it (revision 1) or with another revision would replay on a different course, so `validate` rejects it; the store skips it without a crash and leaves it in storage untouched (new test). Bump `courseRevision` whenever `generate()` changes.

**Scripted recordings.** Regenerated. On the new courses the scripted chasers on seeds 36, 22 and 7 were never hit, so a clean runner was caught at 35.7 s; they are now seeds 3, 5 and 8 (a steering runner wins, an idle one loses). Seed 27 still pays a bribe and seed 56 still passes through a grandmother's open lane.

### 2. People dressed after the owner's references
Officers, grandmothers and women keep the procedural rigid-segment models, rebuilt after `ref-police-a/b/navy`, `ref-granny-a/b` and `ref-woman-a/b`: colours measured on the back views, shapes (long coats with flared skirts, open jacket fronts, trench belt and back storm flap, ponytail, headscarf with knot and back tail, beret and glasses, flat cap, newspaper, cargo pockets, high collar) and bags (checked tote, string bag with loaf and cabbage, handbags, two shopping bags with a baguette). Fabrics come from a new 512 px atlas `cast` built by `tools/make-cast.mjs` from `fabric-disguise.jpg` (cropped, made seamless, tiling checked) plus painted patterns; see `game/ASSETS.md`. The texture is tiled in metres on every box face in the shader, so one atlas still costs one draw call per batch: the whole cast remains 3 draw calls (checked by counting scene objects). The helper's bag now swings in an arc from the shoulder to head height and stays up for 0.75 s, so it reads from the runner's distance. Walkers on the right pavement walk away from the camera and show their backs. Lite draws the same shapes untextured.

Screenshots (`tools/cast/game-shots.mjs` drives a real medium-tier run on the first scripted chaser's course with the game's own steering; `tools/cast/shots.mjs` renders the game's builder in a lineup):
- Behind the runner: [officers](officers-behind.jpg) · [grandmother mid-swing](granny-swing-behind.jpg) · [woman mid-swing](woman-swing-behind.jpg)
- Orbit: [leather officer](officer-leather-orbit.jpg) · [cap officer](officer-cap-orbit.jpg) · [navy officer](officer-navy-orbit.jpg) · [headscarf grandmother](granny-scarf-orbit.jpg) · [beret grandmother](granny-beret-orbit.jpg) · [trench woman](woman-trench-orbit.jpg) · [puffer woman](woman-puffer-orbit.jpg)
- Lineup: [front](cast-front.jpg) · [back](cast-back.jpg) · [mid-swing, front three-quarter](cast-swing-front.jpg) · [mid-swing, back three-quarter](cast-swing-back.jpg)

### Numbers
| Budget | Before | After |
|---|---|---|
| Critical path (gzip) | 132.9 KB | 134.8 KB |
| Photo theme | 501.0 KB | 501.0 KB |
| Characters (now including `cast`) | 73.1 KB | 120.3 KB |
| Whole site | 1,388.7 KB | 1,464.3 KB |
| Medium draw calls (max) | 43 | 48 |
| Medium triangles (max) | 19,966 | 26,556 |
| Orbit script, peak draw calls | 47 | 48 |

Both sides measured on this machine the same way (old branch rebuilt). The draw-call peak moves with what the budget sample sees in its orbit angles on the new course (the chaser's 17-part model entering the frame); the crowd itself is still 3 calls. Triangles rose with the extra clothing parts and rounder spheres.

### Changed tests
- `enforces the rate at every prefix across 500 courses` became `varies cash 2 to 4 per course, mean at most $1,000 per 120 s of running, over 500 courses`: the rule changed from a per-prefix cap to a mean and a maximum; it also checks spacing and that no officer stands within 6 m of a bundle.
- `telegraphs every change and permits clean runs...`: the perfect bot must collect every bundle of the course instead of exactly $300.
- New: `skips stored v2 recordings from an older course revision without deleting them`.

### Still open
- The orbit centres on the runner, so a helper's swing happens about 20 m ahead and is only seen from behind in play; the mid-swing orbit views are lineup renders of the same builder.
- The grandmothers and the leather and navy officers are dark, as in the references; on the grey street in shade they read by silhouette and accessories more than by colour.
- Headless SwiftShader is not a phone: 60 fps on a real phone is unverified.
