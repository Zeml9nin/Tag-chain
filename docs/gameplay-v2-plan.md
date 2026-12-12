# Gameplay v2: plan

Status: plan only. Implementation is not started and not scheduled. Prompt for the implementer: `prompts/gameplay-v2-opus-5.5.md`. Image prompts and sources: `prompts/gameplay-v2-image-prompts.md`, `game/assets-src/gameplay-v2/`.

## Goal
Make the run about reading people, not clearing objects: pick up cash, dodge plain-clothes officers who block the street, get help from grandmothers, and buy a second chance when caught. Make the 360-degree slow-motion orbit show up reliably.

## Rules of the new game
| Topic | Rule |
|---|---|
| Cash | Bundle = $100, in the safe lane. Pacing: 2 to 4 bundles per course, mean about 3 ($300 per 40 s run), so $1,000 takes at least 120 s of running on average over courses; no course above 4. The wallet is kept between runs |
| Bribe | Touch with wallet >= price (wallet carries between runs, stored in the recording as starting cash): pay, chaser gets the money, runner is immune ~2 s, chaser loses ~1.5 s. Price starts at $1,000 and doubles after every payment (1,000, 2,000, 4,000). Not enough money: the run ends |
| Officers | Sidestep across three lanes. Lane = function of (seed, officer, tick). A lean of 0.35 s or more before each move. Contact costs distance as today |
| Grandmothers, women | Walk on the pavements. About one hit per four officers: a bag swing knocks an officer off the road, the lane is open for ~3 s. Visible from 20 m |
| Controls | Left and right only. Jump and slide leave the game, stay in the recording alphabet |
| Orbit | Both roles. Triggers: bribe, near miss, grandmother's hit, final result. 1.4 to 1.8 s, real slow motion, cooldown ~5 s |
| Recordings | Format v2, storage key changes, v1 records skipped without a crash, bots regenerated |

Owner decisions: price starts at $1,000 and doubles each time; $1,000 cannot be collected in under 2 minutes.

**Settled by the owner:** a run can be shorter than 60 s. So the wallet is kept between runs on the device (saved locally) and each recording stores the starting wallet; the 2-minute pace is a cap on cash per second of running, about 3 bundles per run. Default run length 40 s, one constant.

## Steps
1. **Wait for the skin.** Merge PR #8 first. Both change the render code.
2. **World model.** Add cash, officer and pedestrian entries to the registries. World state is a pure function of (seed, tick). Update the course generator, recording version and storage key.
3. **Simulation.** Cash pickup, wallet, bribe with immunity and chaser delay, officer lanes with telegraph, knock-down and open lane, events for the camera and HUD. Tests first: perfect-reaction bot never hit on 200 seeds, idle player hit often, same inputs give same state on 50 recordings.
4. **Bots.** Regenerate the five recordings. One pays a bribe, one passes a grandmother's hit.
5. **Camera.** Find why the orbit was not seen (runner only, 1 s, rare triggers, reduced motion), then add both roles, new triggers and the notice for reduced motion. Evidence: a browser run recording angle and time scale, four screenshots.
6. **Art.** Models and textures from `assets-src/gameplay-v2/`: cash box, three officers, two grandmothers, two women, HUD icons. Procedural placeholders where a file is missing. Brighter hoodie for the runner (dark on dark asphalt today). Instance the crowd.
7. **UI and strings.** Wallet, bribe messages, grandmother message, reduced-motion notice, in Ukrainian and English. Controls help without jump and slide.
8. **Optional: caught cut-scene.** The `seq-caught-*` frames as a short sprite sequence on the result screen. Only if budgets allow.
9. **Balance and budgets.** Script that reports bundles per seed (min, median, max), the share of seeds where a perfect bot reaches $1,000, and how often an idle player is hit. `npm run budget` stays green: critical path <= 220 KB, +300 KB for new art, site <= 10 MB, <= 120 draw calls.
10. **Delivery.** Draft PR against `main`, no merge by the implementer. Unverified items listed: 60 fps on a real phone.

## Added: varied routes (owner request)
Today the runner always goes straight along a two-way street. New: the route changes along the run. Pavements, the roadway, courtyards, parks, road crossings, underpasses, and turns, shown as a 3D illusion.

### Idea: a course is a chain of segments
The seed picks a sequence of segments. Each has a length, a look, a bend and its own hazards. Both roles run the identical sequence, so the world is still a pure function of (seed, tick) and the recording format stays inputs only. The three-lane model and the controls stay; only the surroundings and the hazards change.

| Segment | Look | What changes in play |
|---|---|---|
| Street | Roadway, as now | Officers sweep across lanes |
| Pavement | Shops on one side, pedestrians | Crowd of walkers, grandmothers close by, narrow lanes |
| Crossing | Zebra, traffic lights, cars | Cars pass in timed gaps; cross in a gap or pay distance |
| Courtyard | Between blocks, parked cars, benches, washing lines | Clutter forces lane changes; officers hide behind cars; tighter corners |
| Park | Paths, trees, benches | Wide lanes, fewer officers, more cash, grandmothers more often |
| Underpass | Stairs down, tunnel, stairs up | Dark, stairs slow both roles briefly, cash rich, officers in the tunnel |
| Turn | 90 degree corner at a junction | Camera swings round the bend; lanes keep their meaning; short and fair |

### How it looks like 3D
The course is a path made of straight pieces joined by arcs. Distance along the path (z, as today) stays the simulation's only coordinate. Rendering places each segment in the world and the camera follows the path with a smooth look-ahead into bends. Turns do not need new inputs: left and right keep meaning the lane, not the compass.

### Rules to keep
- Same distance along the path for both roles means the catch rule is unchanged.
- No forks in the first version: a fork would put the roles on different paths. Choice-of-route can come later as a fork that rejoins at equal length.
- Segments are Registry entries (like obstacles and themes), so a new place is data, not new code in the loop.
- Each segment has a length range and weights in `config.ts`; a test proves the course never starts or ends in the middle of a turn, and the telegraph rule holds in every segment.
- Lite tier: same segments with flat shapes. Heavy art loads lazily per segment kind. Budgets stay as in the skin work.

### Extra steps
A. Segment registry and course builder (path, lengths, bends), with tests.
B. Renderer places segments and follows the path; one segment kind at a time: Pavement, Crossing, Courtyard, Park, Underpass, Turn.
C. Per-segment hazards and balance run (cars, stairs, clutter).
D. Camera orbit must still look right on bends and in tunnels (near plane, fog, light).

### Suggested split
Version 2: cash, bribe, officers, grandmothers, camera. Version 3: routes. Reason: both rewrite the world model, but routes also rewrite the renderer, and doing both in one change makes it impossible to review or to find out which change broke the feel. The segment interface is designed in version 2 so that version 3 only adds segment kinds. Open question for the owner: do it as one big change anyway?

### Art needed
Prompts in `prompts/gameplay-v2-image-prompts.md`, section 7: courtyard, park, underpass, crossing, pavement.

## Risks
| Risk | Answer |
|---|---|
| Officers unavoidable on some seeds | Telegraph rule plus a test over many seeds |
| Orbit becomes noise | Cooldown, only on four triggers |
| Old recordings break | Version 2, v1 skipped, nothing deleted |
| Budget overrun by people art | Atlas the characters, instance crowds, lite tier gets flat shapes |
| Two Opus tasks conflict | Strict order: skin merged first |

## Order of work
Skin PR #8 merged, then gameplay v2 PR, then a phone test by the owner.
