# Decision: a run that stays dynamic for 30 minutes (phase 2, step 1)

Goal (concept, owner): "A runner still free at 30 minutes wins." The run should get harder by the minute, show something new as it goes on, and give runner and chaser a comparable load. This step measures and proposes. The simulation, the routes and the sets are unchanged.

## What depends on run time or distance today

- **Ramp over the first 28 sections only** (`game/src/routes.ts:192`, `ramp = min(1, index / 28)`, about 4.6 min at 11 m/s). It raises officer rows from 5 to 7 per section (`:204`, park 3 to 4) and lowers the chance of every third bundle slot by 0.25 (`:196`). After section 28 everything is flat.
- **Grandmothers against the chaser**: never within the first 10 s of chaser travel (`routes.ts:103`, `:292`). Otherwise a flat chance per gap between rows (`:277`, city-6 `granny: 0.6`, `:97`). There are `rows - 1` gaps, so the chaser can meet at most `rows - 1` of them per section against the runner's `rows` officers.
- **Flat in distance**: section weights and adjacency (`Route.mixed`, `:404`), the van chance and the 7-section gap (`:428`, `ambush: 0.3`), the cross-traffic schedule (`game/src/world.ts:45`), and the stairs slowdown (0.55 over 8 m, `game/src/simulation.ts:60`).
- **Flat in time**: the speeds (runner 11, chaser 11.04 on a route, `game/src/config.ts:5,11`, so the chaser closes 0.04 m/s), the catch distance, the 3 m hit penalty and the 1.5 s setback after a bribe (`simulation.ts:116`).
- **Scaling with progress**: only the bribe price, which doubles after each payment (`simulation.ts:118`; $1,000, 2,000, 4,000, 8,000). Wallets persist between runs (`game/src/main.ts:182`), and the start wallet changes everything (see the baseline).
- **The opponent**: its recording first (`reader`, `game/src/recordings.ts:78`), then the autopilot (`opponent`, `:90`; `game/src/bot.ts:43`) with a fixed 35 % deliberate miss rate for a runner (`config.ts:32`, `autopilotMiss`). Nothing changes with time.
- **The 30-minute cap**: `capTicks` (`config.ts:40`) ends the run for the runner (`simulation.ts:135`).

## Baseline: city-6 (bot numbers, not a person)

`node tools/balance.mjs --curve city-6`. The load pass uses 40 seeds for 30 min with catches off. The survival pass uses 200 seeds with catches on. Skilled bots skip 6 % of rows, casual bots 20 %. The full printout is in [baseline-city-6.txt](baseline-city-6.txt). The tool takes 77 to 103 s here (more with a start wallet: 174 s at $3,000).

Load per run-minute (skilled; blocking encounters met, runner / chaser):

| Minute | 1 | 2 | 3 | 5 | 10 | 15 | 20 | 25 | 30 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Runner (officers + van + cars + parked) | 21.4 | 27.1 | 29.1 | 33.9 | 34.1 | 32.2 | 33.9 | 33.9 | 32.8 |
| Chaser (people + cars + parked) | 11.7 | 13.8 | 15.3 | 18.0 | 17.3 | 17.6 | 18.6 | 18.0 | 18.4 |
| Ratio runner / chaser | 1.84 | 1.97 | 1.90 | 1.87 | 1.97 | 1.82 | 1.83 | 1.89 | 1.78 |

Hits per minute: skilled runner 0.5, chaser 0.3; casual runner 1.7, chaser 0.9. Stairs cost each role 1.5 s per minute. Cash offered is $450 to $480 per minute from minute 2 on. Lane changes: runner 20, chaser 9 per minute. The section mix is the same in every 5-minute band (street 17 to 20 %, each underground variant 5 to 7 %). From minute 4 on, nothing new appears and no number moves.

Survival from a $0 wallet: share still running, and the median price reached:

| Configuration | Min 1 | 2 | 3 | 5 | 10 | 15 | 20 | 30 | Run length p10 / median / p90 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Runner skilled vs autopilot chaser | 68 % | 34 % | 24 % | 23 % | 16 % | 3 % | 2 % | 0 % | 0.67 / 1.43 / 12.9 min |
| Runner casual vs autopilot chaser | 34 % | 10 % | 4 % | 2 % | 1 % | 1 % | 1 % | 1 % | 0.35 / 0.94 / 2.0 min |
| Both skilled (matched) | 73 % | 43 % | 33 % | 32 % | 27 % | 22 % | 19 % | 6.5 % | 0.78 / 1.9 / 27.2 min |
| Both casual (matched) | 50 % | 25 % | 17 % | 14 % | 7 % | 4 % | 2 % | 1 % | 0.38 / 1.0 / 6.3 min |
| Chaser skilled vs autopilot runner | 0.5 % | 0 % | | | | | | | 0.11 / 0.24 / 0.50 min |

With a $3,000 start wallet (`--wallet 3000`), the skilled runner's median against the autopilot is 16.6 min instead of 1.4. So the run length depends mostly on the economy and the 6.5 m start gap, not on the route: the chaser closes about 3 m per minute, and the first catch at about 2 minutes is fatal unless the runner already holds $1,000. The autopilot runner (35 % deliberate misses) is caught within 15 s, so a chaser whose opponent's recording has ended wins at once.

## Targets (numbers from `--curve`, the start wallet is $0)

1. Casual runner vs the autopilot chaser: median run 1.5 to 3 min (baseline 0.94).
2. Skilled runner vs the autopilot chaser: median 8 to 12 min (baseline 1.43). 5 to 15 % reach 30 min (baseline 0 %); see the caveat below.
3. Blocking load per minute: runner / chaser between 0.83 and 1.2 in every minute from minute 3 on (baseline 1.78 to 1.97).
4. The difficulty index (blocking per minute times the chaser's edge) never falls from one stage to the next. The first two sections of each stage are calmer (one row fewer).
5. Something new first appears at least every 5 minutes up to minute 20.

Adjusted: the targets use the configuration against the autopilot chaser, because it is a fixed, strong opponent. In the matched runs the chaser bot's own misses decide the result. Caveat for target 2: a bot of one skill varies little from seed to seed, so a median near 10 minutes and a 5 to 15 % tail to 30 minutes pull against each other (see the estimates). A person varies more. The tail target should be re-checked on the owner's phone runs, not only on bots.

## Options

| | Option | What it costs | What it risks | Estimate (skilled / casual median, reach 30, ratio) |
|---|---|---|---|---|
| 0 | Leave it flat | nothing | the owner's complaint stays: flat after minute 4, a load ratio of 1.9, a 1.4 min skilled median | 1.43 / 0.94 min, 0 %, 1.86 (measured) |
| A | Stage table by section index: allowed section types, rows per section, grandmother chance, van chance, plus a grandmother at the section start (gap 0) | route data in `routes.ts`, a new set | moves hits and load, but barely moves run length on its own (the closing rate is set by the speed edge) | load ratio 0.98 (scratch run); run length not measured on A alone |
| B | Opponent autopilot skill by minute (runner miss rate from 35 % falling, reaction distance) | `bot.ts`, data only | touches only runs that outlast the opponent's recording; does not shape the player's own curve | not measured |
| C | Chaser speed edge by minute (0.015 m/s at the start, rising to 0.06) | one table in `config.ts`, one line in `simulation.ts` behind rules 7 | this is a simulation rule: it must be versioned; too steep makes the end a wall | with A, see below |

## Five views

- Art: A brings the underground variants in one by one, so each is noticed. The early streets show no stairs or vans. No new assets.
- Performance: no new geometry. Late stages hold 7 rows per section, which city-6 already reaches after minute 4. Stair and crossing adjacency stays as it is (budgets measured in `docs/rules6/decision.md`). Needs a `check:budget` run on the new set (not done here).
- Gameplay: C is the only lever that moves run length strongly. A makes the minutes feel different and balances the roles. B fixes the 15 s autopilot runner.
- Player: the first 2 minutes are learnable (no stairs, no crossing, no van). The chaser sees as many people as the runner sees officers.
- Rights and privacy: data only; no images, names or brands.

## Choice: A + C in a new set `city-7` (rules 7); B is the next step

Stage table, keyed by section index; the minutes are for a runner at 11 m/s, 6.1 sections per minute:

| Stage | Sections (min) | Section types in | Rows per section (park, crossing) | People vs chaser per gap, gap 0 included | Van chance | Chaser edge m/s | New in this stage |
|---|---|---|---|---:|---:|---:|---|
| 1 | 0 to 11 (0 to 2) | street, pavement, park, courtyard, turn | 4 (2, 4) | 0.8 | 0 | 0.015 | base set |
| 2 | 12 to 30 (2 to 5) | + crossing, underpass | 5 (3, 4) | 0.85 | 0 | 0.035 from min 3 | cross traffic, stairs |
| 3 | 31 to 60 (5 to 10) | + arcade | 5 (3, 4) | 0.9 | 0.3 | 0.055 from min 8 | van ambush, arcade |
| 4 | 61 to 91 (10 to 15) | + underpass-turn | 6 (4, 4) | 0.95 | 0.3 | 0.055 | bent underpass |
| 5 | 92 to 121 (15 to 20) | + concourse | 6 (4, 4) | 1.0 | 0.4 | 0.055 | concourse, more vans |
| 6 | 122 on (20 to 30) | all ten | 7 (5, 4) | 1.0 | 0.45 | 0.06 from min 22 | densest rows |

The first two sections of stages 2 to 6 have one row fewer. Section weights inside a stage stay those of city-6. The edge applies by tick, so it is the same for both roles.

Estimates (scratch prototype, not committed; same tool, city-6 code changed in a copy; bots, $0 wallet):
- runner skilled vs autopilot: 1.96 / **14.4** / 25.0 min, 4.0 % reach 30. Six of those 8 runs end with the chaser ahead in another lane, so the clean share is about 1 %.
- runner casual vs autopilot: 0.47 / **1.9** / 9.3 min.
- Load ratio: mean **0.98**; per minute 0.79 to 1.16.
- Blocking per minute: about 16.6 in minute 1, 24 in minutes 5 to 10, 29 in minute 15, 30 in minute 20, 33 to 34 in minutes 25 to 30. Minute 2 (16.1) dips just below minute 1.
- Of the targets, 1, 3 (from minute 3) and 5 are met. Target 2 is not yet met. Step 2 tunes the edge in minutes 3 to 8 (sampled variants: 0.03 / 0.05 gave a 15.4 min median and 2 % reach; a flatter 0.01 to 0.05 gave 21 min and 6.5 %). A real 30-minute tail needs an economy lever (more cash in late stages, or an owner rule on bribes), which is an owner decision.

Rejected: 0, flat and lopsided; A alone, it balances the load but cannot set the run length; B alone, it never touches the player's own curve; C alone, the load stays at 1.9 and nothing new appears.

## Versioning

- city-1 to city-6 are released and frozen. Their digests in `game/tests/rules6.test.ts` (city-6 `61e64e85`) must not change. All changes go into a new set `city-7` with `rules: 7`, registered through `sets` (`routes.ts`). `current` moves to it, and the set gets its own digest test. Every new branch is behind `rules >= 7`, so earlier sets take the same code paths as today.
- The roadmap's metro chapter is planned as `city-7`; it moves to the next set (`city-8`). This is a naming note for the owner.
- Old recordings: a recording names its set (`setId`) and course revision (`course`, `recordings.ts:19-21`). City-6 recordings still validate and replay on frozen city-6 (`playback.ts:14`). Matchmaking picks only `setId === current` (`recordings.ts:198`), so they stop being chosen as opponents without a crash. Until local city-7 recordings exist, the scripted recordings fill in, made on `current` (`recordings.ts:103`).
- Deterministic: stage lookup by section index (the seed and the distance), the edge by tick, at 60 Hz, with no `Date.now` or `Math.random`. Recordings store inputs only.

## Step 2 plan

1. `routes.ts`: `stages7` table plus `stageOf(i)`; `city-7` (rules 7) using it in `mixed`, `candidate`, `populate` (rows, grandmother gaps from 0, calm sections); `current = 'city-7'`.
2. `config.ts` edge table by minute; `simulation.ts` `advance` uses it for the chaser on rules ≥ 7 only.
3. `tests/rules7.test.ts`: city-1 to city-6 digests unchanged; city-7 digest; stage types never appear before their stage; adjacency rules hold.
4. Number tests (fast sample): load ratio 0.83 to 1.2 from minute 3 on; the casual runner median 1.5 to 3 min.
5. The skilled median and the tail stay a reported `--curve` number (too slow for Vitest).
6. Re-tune the edge with `--curve city-7`; run `check:budget` on city-7 (lead); captures of each stage's first new type.
7. Then B (the autopilot runner's miss rate by minute) as its own step.

Owner decisions: the economy for a 30-minute tail (cash per minute in late stages, or the price doubling); whether the targets are judged against the autopilot chaser or on phone runs; the set name city-7 (metro moves to city-8).
