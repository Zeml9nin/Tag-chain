# Gameplay v3 prompt: varied routes (works for the agent or the agent, medium effort)

Run only after gameplay v2 (PR #11, branch `the agent-gameplay-v2`) is merged to `main`; it builds on the world model from v2. Design in plain words: `docs/gameplay-v2-plan.md`, section "Added: varied routes". Do the rollout in two pull requests: step 1 types Street, Pavement, Crossing, Turn; step 2 types Courtyard, Park, Underpass. Start with step 1 unless told otherwise.

```
Make the route of "Tag Chain" (repository trionis-dev/Tag-chain, `game/`, TypeScript strict, Vite, three.js, Vitest) vary along the run instead of always being a straight two-way street. The reader is the repository owner, who will play it on a phone and read the diff. Read first: `docs/gameplay-v2-plan.md`, `docs/concept.md`, `game/README.md`, `game/ASSETS.md`, `game/assets-src/gameplay-v2/README.md`, and the code. Terminology: recording, opponent, runner, chaser, chain.

# OUTCOME
A course is a chain of SEGMENTS picked by the seed. A segment has a type, a length (60 to 120 m, tune), a bend (straight, left, right), a look and its own hazards. With a run of about 40 s (about 440 m) there are 4 to 6 segments, so the surroundings change about every 8 to 10 seconds.
Step 1 types: Street (officers sweep across lanes), Pavement (crowd of walkers, grandmothers close by, narrow lanes), Crossing (cars pass in timed gaps; cross in a gap or lose distance), Turn (a 90 degree corner; the camera swings round the bend). Step 2 types: Courtyard (parked cars, benches, laundry lines, officers hide behind cars), Park (wide lanes, fewer officers, more cash, grandmothers more often), Underpass (stairs down and up slow both roles briefly, dark tunnel, cash rich).

# STARTING POINT (facts from the v2 review, check them against the code)
- v2 modules: `world.ts` (seeded world: officers, pedestrians, cash as a function of seed and tick), `crowd.ts` (instanced pedestrians), `bot.ts` (scripted recordings), `camera.ts` (director for both roles, 1.6 s orbit, five-second cooldown), `simulation.ts`, `recordings.ts` (format v2, starting wallet stored in the recording, v1 skipped).
- Tools to extend, not rewrite: `game/tools/balance.mjs`, `game/tools/orbit.mjs`, `game/tools/budget.mjs`, `game/tools/make-assets.mjs`.
- Baseline numbers: critical path 132.9 KB gzip, photo theme 501 KB, characters 73 KB, whole site 1.39 MB, medium tier 43 draw calls and about 20k triangles, 31 tests. Keep all budgets green and report the new numbers next to these.
- v2 gave every course exactly 3 bundles (min, median and max all 3), so no course is richer than another. Segments must change that: Park and Underpass carry more cash, Pavement and Crossing less, while the cap of $1,000 per 120 s of running still holds on every course.
- In v2 a clean player with no spending can afford the first bribe only after four runs. After segments, report this number again and keep it between three and five runs.
- Officers, grandmothers and women in v2 are built from the existing procedural models; only the cash bundle uses an owner image. In step 1 give the officers (three outfits), the grandmothers (two) and the women (two) textures and colours from the owner's references in `game/assets-src/gameplay-v2/` where they fit, within the character budget.
- The device wallet is shared by both roles. Do not change that.

# HOW IT LOOKS 3D
The course is a path of straight pieces joined by arcs. Distance along the path (z, as today) stays the simulation's only coordinate, so the catch rule and the three-lane model do not change. The renderer places each segment in the world and the camera follows the path with a look-ahead into bends. Left and right keep meaning the lane, not the compass. The 360-degree orbit must look right on bends and in tunnels (near plane, fog, light).

# FOUR REQUIREMENTS
1. Player: a change about every 10 s, always announced a little before it (a sign, a bend, stairs). No forks. Every hazard is readable at first sight and the telegraph rule from v2 holds in every segment. A course never starts or ends inside a bend. Test these over many seeds.
2. Code: one shared segment interface and a registry (like obstacles and themes). A new type is one file plus one register line. The simulation sees only distance and a segment's hazard data; rendering is separate. Each type has its own tests. Segment lengths and weights live in `config.ts`.
3. Machine: only the current, next and previous segment exist in memory; build them from a pool and release them after use; instance crowds and props; textures of a type load the first time it is needed and are shared as atlases; the lite tier gets flat shapes and colours. Per-type budgets in `npm run budget`, on top of the existing ones (critical path <= 220 KB gzip, whole site <= 10 MB, <= 120 draw calls, decoded textures <= 64 MB). Measure that nothing leaks over 50 consecutive runs.
4. Scale: each recording stores the id of the segment set it was recorded on (a new field, recording format v3 or a minor bump; decide and document, keep v2 records replaying). Released sets are frozen; a new type goes into a new set. Replaying any stored recording gives the same result as when it was recorded. Test it with a fixture recording per set.

# ART
Use the images in `game/assets-src/gameplay-v2/` as the owner's sources (atlases for pavement shopfronts, courtyard, park, underpass, road crossing; references for cars, street props, crowd, traffic people, stairs, turns). `ref-*` and the two real-photograph references (`ref-underpass-stairs`, `ref-turn-vistas`) are looks for modelling only and never ship; originals never ship either; convert to WebP or AVIF and list every shipped asset in `game/ASSETS.md` with source and licence ("generated by the repository owner with an image generator; owner checks the terms; not CC0"). Where a file is missing build a procedural placeholder and list it under "Needed". No real brand names, badges or lettering.

# CHARACTERS AND ANIMATION (part of v3, after the routes work builds)
Owner references already in `game/assets-src/gameplay-v2/`: `ref-actions.jpg`, `ref-actions-woman-runner.jpg`, `ref-actions-granny-b.jpg` (run, stumble, fall, get up, stop poses for the runner, a woman and a grandmother), `seq-caught-1/2/3.jpg` (storyboard of the runner being stopped and taken away; a game scene, keep it neutral and non-graphic), `icons-hud.jpg`, `cash-sheet.jpg`. Plus the runner and chaser looks `ref-runner.jpg`, `ref-chaser.jpg` and the fabrics.
1. Runner and chaser polish: replace the painted face and blob hands with readable ones (simple shaped hands with a thumb, nose and brow relief, hair or cap detail), hide the capsule joints (overlapping sleeves, cuffs, knees), keep the hoodie, pink cap, pixel uniform and sleeve patch. Characters stay under 400 KB total.
2. Animation set per role from the action strips: run cycle, lane change lean, stumble, fall and get up, stop, caught. Build them as procedural pose keyframes on the existing rigs (no skinned imports) with timing from the strips; the same poses for the recording replay, driven only by simulation state so replays stay identical.
3. Caught sequence: a short 3-frame sprite or pose sequence on the result screen from `seq-caught-*`, only if the budget allows; skip otherwise and say so in the report.
4. Screenshots of every pose for both roles in `docs/v3/characters/`, checked on phone size, plus one orbit per role.
Order: do the polish first (can be a separate pull request if the routes work is large), then animation.

# CONSTRAINTS
- Fixed 60 Hz simulation, seeded RNG, no Date.now or Math.random in the simulation. Same seed and inputs give the same state and result.
- Existing tests change only where a rule changed; one line in the report per changed test; never delete or weaken a test to get green.
- Do not change the bribe, wallet, officer or grandmother rules from v2, except where a segment gives them different weights.
- Strings in Ukrainian and English tables for new signs and messages.

# ACCEPTANCE
- `npm ci && npx tsc --noEmit && npm test && npm run build && npm run budget` pass.
- A script reports, over 500 seeds, the segment mix, run length in segments, and that no course breaks the requirements in item 1.
- Screenshots of each new segment type and of one orbit on a bend, in `docs/v3/`.
- No "ghost" wording anywhere.

# DELIVERY
New branch from `main`, DRAFT pull request against `main`, no merge, no changes to other branches. Report (max 40 lines): what changed, test list with changed tests explained, budget numbers including leak check, assumptions (max 10 lines), what is not verified (60 fps on a real phone).
```
