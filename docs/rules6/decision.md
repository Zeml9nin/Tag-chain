# Decision: rules 6 (cross traffic and people against the chaser)

Goal (owner's phone feedback): crossing cars that are not a metronome and not one-directional, and a chaser who visibly meets grandmothers and women in his way, so that the runner is not the only role with obstacles. City-1 to city-5 stay frozen (digest test in `game/tests/rules6.test.ts`); the new law is the set `city-6` (`rules: 6`), the set for new runs.

## Why the owner did not notice people against the chaser (city-5)

- Rare: 2.6 per 1,000 m against 31.5 officers for the runner, none in the first 10 s (`node tools/balance.mjs --roles city-5`). At 11 m/s that is one every 35 s.
- Nothing marks her as an obstacle for the chaser: same scarf/beret look and sidestep as the officers, whom the chaser passes through on rules 5. When she does stop the chaser there is no caption; the only grandmother caption ("Бабуся заступила дорогу!") comes from the helper women's strike on an officer in front of the runner (`ui.ts`, `help` event), which does not touch the chaser at all.
- As runner: she steps in 7 to 36 m ahead of him (median 14 m, scratch measurement over 100 seeds), he runs through her, and her effect on the chaser happens behind the camera.

## Options with numbers (200 seeds, 28 sections each; matched skill: both roles steer and skip the same 6 % of rows)

| | Option | Chaser / runner blocking rows per 1,000 m | Time lost per 1,000 m runner / chaser | Caught within 300 s | Median catch |
|---|---|---:|---:|---:|---:|
| 0 | city-5 (before) | 6.0 / 34.9 (17 %) | 0.23 / 0.03 s | 66 % | 69.3 s |
| A | One person per section at most (city-5 law, chance 1) | about 11 / 35 (about 30 %, estimate) | not measured | not measured | not measured |
| B1 | Per gap between officer rows, chance 0.25 | 12.3 / 35.7 (34 %) | 0.23 / 0.05 s | 64 % | 69.6 s |
| B2 | ... chance 0.4 | 17.2 / 35.7 (48 %) | 0.23 / 0.07 s | 62 % | 72.2 s |
| **B3** | **... chance 0.6 (chosen)** | **23.9 / 35.7 (67 %)** | **0.24 / 0.10 s** | **57 %** | **68.4 s** |
| B4 | ... chance 0.8 | 30.4 / 35.7 (85 %) | 0.24 / 0.13 s | 54 % | 67.1 s |

Traffic: T0 city-4/5 (one car per cross road, fixed 210-tick cycle, one direction per car for ever); T1 the same cycle with a seeded direction per pass (gaps still exactly 3.5 s); T2 one seeded irregular schedule per cross road (one car at a time, never one from each side at once); **T3 (chosen)**: two carriageways per cross road (near one left to right, far one right to left), each with its own seeded slots: 200-tick slots, 0 to 59 ticks jitter, 25 % empty (never two empty in a row), 30 % two cars in a row before an empty slot, pace 26, 32 or 40 ticks per lane. Measured on 504 cross roads: lane-entry gaps 88 to 458 ticks (1.5 to 7.6 s), p10 158, median 206, p90 387; no gap length above 5 % of the gaps; a car from each side in the lanes at once on every cross road; car blocking rows per 1,000 m 1.0 to 1.8 (both roles).

## Five views

- Art: T3 shows two cars per road at times and real two-way traffic; cars slow to a third of their approach speed on the zebra. People against the chaser now also wear the women's trench and puffer looks. No new assets.
- Performance: no new draw calls or assets; up to about five cars per carriageway are drawn through the same blocking-car batch; the car lookup is a fixed loop over six slots without allocation.
- Gameplay: one car per carriageway in the lanes at any tick, so a lane is always free; the car is in view at least 1.5 s before it enters the lanes and the pedestrian light turns red 0.75 s before (tests). Steering bots (runner and chaser, 40 seeds, 300 s) passed 909 carriageways without a car hit. People step in 1.2 s before the chaser's earliest arrival with the officers' lean warning; the runner passes them.
- Player: the chaser now meets two to three people per section, in his view 13 to 40 m ahead when she steps in (p10 to p90). When one stops him, a caption tells both roles ("Бабуся заступила дорогу!" for him, "Бабуся допомогла!" for the runner; women use the existing woman lines). The runner still runs through them visually (unchanged from rules 5).
- Rights and privacy: no new images, names or brands.

## Choice

T3 and B3 in `city-6` (`game/src/routes.ts`, `game/src/world.ts` `flow`/`cars`/`pose`), drawing in `game/src/crowd.ts` (`flowX`, lights), one cross road per pair in `game/src/scenery.ts` `crossRoads`, the caption from `game/src/main.ts` (event `stopped`, read from the state; the simulation is unchanged). Targets: chaser blocking rows at least 55 % of the runner's, catch within 300 s at least 50 %, median catch within 15 % of city-5: met (67 %, 57 %, -1 %).

Rejected: A, too few to notice; B1 and B2, still under half the runner's count; B4, catch share near half and the street fills with people; T0 and T1, metronomic; T2, never one from each side at once; letting the helper women strike the chaser, which needs timing from the actors' positions (simulation change).

Owner decisions: whether "comparable" should go further than B3 (B4 numbers above); whether the runner should see people step aside instead of running through them (visual work, not done here).
