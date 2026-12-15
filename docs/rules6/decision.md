# Decision: rules 6 (cross traffic and people against the chaser)

Goal (owner's phone feedback): crossing cars that are not a metronome, not one-directional and do not drive out in jerks, and a chaser who visibly meets grandmothers and women in his way, so that the runner is not the only role with obstacles. City-1 to city-5 stay frozen (digest test in `game/tests/rules6.test.ts`); the new law is the set `city-6` (`rules: 6`), the set for new runs.

## Why the owner did not notice people against the chaser (city-5)

- Rare: 2.6 per 1,000 m against 31.5 officers for the runner, none in the first 10 s (`node tools/balance.mjs --roles city-5`). At 11 m/s that is one every 35 s.
- Nothing marks her as an obstacle for the chaser: same scarf/beret look and sidestep as the officers, whom the chaser passes through on rules 5. When she does stop the chaser there is no caption; the only grandmother caption ("Бабуся заступила дорогу!") comes from the helper women's strike on an officer in front of the runner (`ui.ts`, `help` event), which does not touch the chaser at all.
- As runner: she steps in 7 to 36 m ahead of him (median 14 m, scratch measurement over 100 seeds), he runs through her, and her effect on the chaser happens behind the camera.

## Options with numbers (200 seeds, 28 sections each; matched skill: both roles steer and skip the same 6 % of rows)

B1, B2 and B4 were measured with the first traffic draft (paces 26 to 40 ticks per lane); B3 is the final build.

| | Option | Chaser / runner blocking rows per 1,000 m | Time lost per 1,000 m runner / chaser | Caught within 300 s | Median catch |
|---|---|---:|---:|---:|---:|
| 0 | city-5 (before) | 6.0 / 34.9 (17 %) | 0.23 / 0.03 s | 66 % | 69.3 s |
| A | One person per section at most (city-5 law, chance 1) | about 11 / 35 (about 30 %, estimate) | not measured | not measured | not measured |
| B1 | Per gap between officer rows, chance 0.25 | 12.3 / 35.7 (34 %) | 0.23 / 0.05 s | 64 % | 69.6 s |
| B2 | ... chance 0.4 | 17.2 / 35.7 (48 %) | 0.23 / 0.07 s | 62 % | 72.2 s |
| **B3** | **... chance 0.6 (chosen)** | **23.3 / 35.1 (66 %)** | **0.23 / 0.10 s** | **58 %** | **68.3 s** |
| B4 | ... chance 0.8 | 30.4 / 35.7 (85 %) | 0.24 / 0.13 s | 54 % | 67.1 s |

Traffic: T0 city-4/5 (one car per cross road, fixed 210-tick cycle, one direction per car for ever); T1 the same cycle with a seeded direction per pass (gaps still exactly 3.5 s); T2 one seeded irregular schedule per cross road (one car at a time, never one from each side at once); **T3 (chosen)**: two carriageways per cross road (near one left to right, far one right to left), each with its own seeded slots: 200-tick slots, 0 to 59 ticks jitter, 25 % empty (never two empty in a row), 30 % two cars in a row before an empty slot, one constant pace per carriageway of 18, 22 or 26 ticks per lane (about 7.8, 6.4 or 5.4 m/s) along the whole cross road. Measured on 504 cross roads: lane-entry gaps 64 to 458 ticks (1.1 to 7.6 s), p10 158, median 206, p90 387; no gap length above 5 % of the gaps; a car from each side in the lanes at once on 503 of 504 cross roads; car blocking rows per 1,000 m 1.0 (city-5) to 1.2 (both roles).

Jerks (owner's second note): on city-1 to city-5 the drawn car covered about 36 m in 17 ticks on the way in, crossed at 3.9 m/s, then left over 76 ticks (speed jumps at 1.6 lanes from the middle), and it was drawn at whole ticks only. Now: rules 6 cars drive at one constant speed, the drawn position is the simulated one everywhere (no visual trick); on the earlier sets the simulated in-lane positions are unchanged (digest test) and only the drawn part outside 1.6 lanes changed: the lane speed at the edge, then 1.5 m/s² smoothly up (leaving) or down (approaching), with up to five cars per cross road in view instead of one. Every moving car is drawn at the clock's fractional tick (`sub`, `render.ts`), so it glides between simulation ticks. Test: largest change of drawn speed 0.00083 m per tick per tick (bound 0.002), top speed 15.2 m/s at 40 m out (bound 16).

## Five views

- Art: T3 shows two cars per road at times and real two-way traffic; cars keep one speed on rules 6 and brake smoothly for the zebra on the earlier sets. People against the chaser now also wear the women's trench and puffer looks. No new assets.
- Performance: no new draw calls or assets; the car lookup is a fixed loop over a few slots without allocation. The first draft drew every car in view and took max scene triangles to 102,404 (limit 100,000, `npm run check:budget`). Now on max the cross cars share the old peak of eight cars with the kerb cars (two cross plus six kerb; cars within 12 m of the path first, so every car that can collide is drawn); far cars on max appear only when that share has room. After: max scene triangles 95,150, medium 38,190, lite 12,798 (SwiftShader run).
- Gameplay: one car per carriageway in the lanes at any tick, so a lane is always free; the car is in view at least 1.5 s before it enters the lanes and the pedestrian light turns red 0.75 s before (tests). Steering bots (runner and chaser, 40 seeds, 300 s) passed 909 carriageways without a car hit. People step in 1.2 s before the chaser's earliest arrival with the officers' lean warning; the runner passes them.
- Player: the chaser now meets two to three people per section, in his view 13 to 40 m ahead when she steps in (p10 to p90). When one stops him, a caption tells both roles ("Бабуся заступила дорогу!" for him, "Бабуся допомогла!" for the runner; women use the existing woman lines). The runner still runs through them visually (unchanged from rules 5).
- Rights and privacy: no new images, names or brands.

## Choice

T3 and B3 in `city-6` (`game/src/routes.ts`, `game/src/world.ts` `flow`/`cars`/`pose`), drawing in `game/src/crowd.ts` (`flowX`, `crossAt`/`crossCars` for the earlier sets, lights), one cross road per pair in `game/src/scenery.ts` `crossRoads`, the caption from `game/src/main.ts` (event `stopped`, read from the state; the simulation is unchanged). Targets: chaser blocking rows at least 55 % of the runner's, catch within 300 s at least 50 %, median catch within 15 % of city-5: met (66 %, 58 %, -1 %).

Rejected: A, too few to notice; B1 and B2, still under half the runner's count; B4, catch share near half and the street fills with people; T0 and T1, metronomic; T2, never one from each side at once; letting the helper women strike the chaser, which needs timing from the actors' positions (simulation change).

Owner decisions: whether "comparable" should go further than B3 (B4 numbers above); whether the runner should see people step aside instead of running through them (visual work, not done here).

## Addendum: city-6 content (underground variants, stairs, van timing)

City-6 was a preview set until PR #36 merged into `main`; it is released with that merge and frozen from then on (new rules go into a new set). City-1 to city-5 are unchanged (digests in `game/tests/rules6.test.ts`), and city-6 now has its own digest (`61e64e85`), which changes only on purpose.

- **Weights and shares.** The city-3 weights plus `undergroundWeights` (arcade, underpass-turn and concourse 2 each; the underpass keeps 2), with crossing 4 instead of 2 (see adjacency). Over 2,000 seeds × 183 sections (`game/tests/city6.test.ts`): street 17.6 %, pavement 12.8 %, courtyard 12.8 %, park 12.8 %, crossing 11.2 %, turn 10.9 %, underpass 5.6 %, arcade 5.6 %, concourse 5.6 %, underpass-turn 5.1 %. So 21.9 % of sections are below the street (city-5: 13.6 %), and each new type comes about once every 18 sections, roughly 3 minutes.
- **Adjacency (rules 6, `Route.mixed`).**
  - An odd section next to a bend draws no bend, so `turn` and `underpass-turn` never meet (`path.frame` shows one bend at a time).
  - An odd section next to a type with stairs (`stairs` flag) draws no other type with stairs and no crossing (`traffic` flag). An odd section next to a crossing draws no type with stairs.
  - Why two halls never meet: keeping neighbouring halls at the lower level without stairs between them is not cheap. It touches the ground and ceiling functions, all four stair builders, the tile light bake (daylight down each flight) and needs a ramp between the −3 m and −4.4 m floors. So two underground types never meet, and there is no capture of an underground-to-underground transition.
  - Why no crossing next to stairs (budget, measured with `check:budget`, SwiftShader):
    - Max, a crossing entered from an underpass: 105,868 and 108,072 scene triangles on base 74553b7 itself (two frames of seed 56), over the 100,000 limit. Eight fleet cars make 53,408 of that. This is a pre-existing case in city-4 to city-6 that the base's budget route did not sample.
    - Lite, arcade into crossing: 17,128, over the 15,000 lite crossing limit.
  - Without this rule the budget fails. With it, every type with stairs is entered from and left to each of street, pavement, turn, courtyard and park (the bent underpass: the four that are not bends).
- **Stairs.** The stairs look the same in all four types, so on rules 6 they slow both roles the same way in all four: 0.55 of speed over 8 m at each end (`simulation.ts`). Up to rules 5 only the underpass slows (test). Balance (`node tools/balance.mjs --roles city-6`, 200 seeds, 6 % rows skipped; blocking rows runner / chaser, seconds lost per 1,000 m runner / chaser, caught within 300 s, median catch):

  | Build | Blocking rows | Seconds lost | Caught | Median |
  |---|---:|---:|---:|---:|
  | Base | 35.1 / 23.3 | 0.23 / 0.10 s | 58 % | 68.3 s |
  | New content, no slowdown in the new types | 35.6 / 23.4 | 0.21 / 0.10 s | 53.5 % | 66.9 s |
  | Final (slowdown in all four) | 35.6 / 23.4 | 0.24 / 0.11 s | **65.5 %** | 68.3 s |

  Stairs cost each role about 2.4 s per 1,000 m at 11 m/s (computed: 2.03 stair sections per km × 1.19 s), up from about 1.5 s before this step. The time is the same for both roles. But while the runner is on the stairs and the chaser is not yet, the gap shrinks to 0.55 of itself, so close chases end there more often. In a first draft without the crossing rule, a milder 0.75 for all four gave 55 % against 68 % for 0.55 (one run each, about ±3.5 points sampling noise).
- **Van ambush (rules 6 only, `ambush6` in `routes.ts`).**
  - Timing: the van rolls in at −5.2 s and stops at −4.2 s. The doors open at −3.2 s, 35.2 m ahead of a runner at full speed (was 50.6 m). Officers leave the van 0.25 s apart, run at 10 m/s, and take posts 6 m apart starting 6 m past the van.
  - Warning: over 1,503 city-6 vans, the shortest time between an officer reaching his post and the runner's earliest arrival is 1.85 s (bound 1.5 s, test). The van caption still shows from the stop until 1 s after the doors open, and every later sidestep leans first.
  - Captures in `city6/`: `<tier>-van-*-1-stopped` to `7-at-posts`.
- **Cross cars on max (`crowd.ts`, all sets, drawing only).**
  - Before: the eight-car cap (cross cars first, then kerb cars) put 53,408 fleet triangles into a crossing frame.
  - Entering a crossing at nominal ticks took the max scene to 104,630 to 112,028 triangles in 7 of 8 frames on base 74553b7 itself (seed 56; from a turn, a street or an underpass). That is over the 100,000 limit. The base budget run passed only because its bot-run ticks were lighter; this step's route sampled a 104,484 frame and failed.
  - Far cross cars (more than 12 m along the cross road) show only through the cross street's gap between the corner buildings. Pixel comparison of two capped frames: a build that drew far cars in the view angle first gave the same picture, and only the runner's stride differed. So nothing visibly pops.
  - Now cross cars within 12 m of the path (every car that can collide) are always drawn. Far cross cars and kerb cars share six on max instead of eight. Medium and lite are unchanged.
  - After: max scene 98,028 (`check:budget`, peak at a turn); max crossing 91,132.
  - Test: at most six unless more are within 12 m, and all of those are drawn (918 of 2,240 crossing frames over 16 seeds are capped). Captures: `city6/max-crossing-cap-1`, `-2`.

Owner decisions:
- Is 65.5 % caught within 300 s acceptable? It is above the 50 % floor.
- Crossing weight 4: crossings stay at 11.2 % against 13.7 % in city-5.
- Should two underground types meet one day? That needs the level-floor work above.
- The six-car cap also applies to city-4 and city-5 drawing on max. Their simulation is untouched.
