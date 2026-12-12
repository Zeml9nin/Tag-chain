# Patch v1 report

Filled in during Phase 1 of `prompts/patch-v1-opus-5.5.md`. Audited commit `76aba25` (main). No file under `game/` was changed. Throwaway checks ran in a scratch copy of `game/` outside the repo.

## Run

All commands re-run in this session, Node 22, from `game/`.

| Step | Command | Result |
|------|---------|--------|
| Install | `npm ci` | OK, exit 0 |
| Typecheck | `npx tsc --noEmit` | OK, no errors, exit 0 |
| Test | `npm test` | 12/12 passed in 1 file (`tests/game.test.ts`), exit 0 |
| Build | `npm run build` | OK. `dist/assets/index-*.js` 496.75 kB, gzip 128.73 kB; CSS 2.74 kB. Exit 0 |
| Dev server | `npx vite --port 5199` | Ready in 135 ms; `/` and `/src/main.ts` return 200 |
| Browser check | `vite preview`, Playwright, headless Chromium (SwiftShader WebGL), 390x780, keyboard and mouse | Menu renders in en and uk (language toggle works). Three full runs: runner with motion on (won at 60 s, 63.8 s real time), runner with reduce on (caught at tick 526, 9.2 s real time), chaser vs the run-2 recording (caught at tick 1299, result screen shows "Link 2"). All three saved to `tag-chain.v1`. After each run 0 canvases remain. Console: no errors; only GPU "ReadPixels stall" warnings caused by the screenshots |
| Replay check | Saved browser recordings replayed in Node with `step()` | All three reproduce exactly: runner@3600, chaser@526, chaser@1299 |
| Orbit check | HUD distance sampled every 50 ms in the page, 30 s per run | Motion on: slow phases of about 1 s starting at 2.0 s, 14.5 s and 27.7 s (each more than 8 s apart). Reduce on: no slow phase longer than 0.2 s (the 0.2 s blips are the 3 m collision setbacks) |
| Swipe check | Mouse drag 75 px left on the canvas during a run | Saved recording contains `[1720, "L"]` |

## Checks that passed

| Requirement (source) | Evidence |
|----------------------|----------|
| Simulation is pure (CONSTRAINTS) | `simulation.ts` imports only `config`, `content`, `registry`, `types`; `content.ts` imports only `registry`. `grep -nE "three\|document\|window\|Date\.now\|Math\.random\|performance\|localStorage\|navigator"` over `simulation, config, content, registry, types, recordings` returns nothing. RNG is an LCG in `simulation.ts:13-16` |
| Determinism (MVP 3, acceptance) | Scratch test: two runs, seed 77, about 180 random inputs per actor, deep-equal final state (`chaser@535`). `step()` does not mutate its input state (JSON snapshot unchanged). Existing test `game.test.ts:35-48` replays each bot twice |
| Catch rule (concept) | `simulation.ts:43-45` same lane and strict `<` 1.15 after both actors move; `game.test.ts:49-62` covers both sides of the threshold, lanes, and a catch on the last tick |
| Timer rule (concept) | `config.ts:26` limit = 3600; `game.test.ts:63-67` ends at tick 3600 with runner win |
| Recording format (CONSTRAINTS, acceptance) | `types.ts:8-19` has `v: 1`, `seed`, `role`, `cityId`, `mapThemeId`, `cosmetics`, `durationTicks`, `inputs`, `result`, `meta`. Recordings are 486-612 bytes as JSON |
| Recording round-trip and migrate (CONSTRAINTS) | `game.test.ts:68-96`; browser-saved recordings replay exactly (see Run) |
| Saved run becomes an opponent (acceptance) | Browser: the chaser run picked the runner recording saved one run earlier; chain depth 1 -> 2 |
| Playable in both roles on first launch (acceptance) | Five scripted recordings (`recordings.ts:45-66, 77`): 3 chasers, 2 runners. Scratch matchups: a runner that only follows the coin lane beats all 3 chaser bots; a chaser doing the same catches both runner bots (tick 693 and 601). Browser runs in both roles |
| Camera effect logic (MVP 6) | See F-01 |
| Reduce camera motion (acceptance) | `camera.ts:9` returns before subscribing; `game.test.ts:124-128`; browser orbit check |
| three.js resources disposed (CONSTRAINTS) | `render.ts:62-76` disposes every mesh geometry and material, InstancedMesh, renderer, forces context loss and removes the canvas. Called at run end (`main.ts:95`) and when leaving the title (`main.ts:22-25`). Browser: 0 canvases after each run |
| Typed event bus (CONSTRAINTS) | `types.ts:21-43`; simulation returns events (`simulation.ts:78-79`), `main.ts:72` dispatches; camera and HUD subscribe |
| RecordingStore interface (MVP 5) | `recordings.ts:68-72`, `LocalRecordingStore` takes an injected `Storage` |
| Registries, attachment slots, animation states (CONSTRAINTS) | `registry.ts:3-14`; `models.ts:38-43` slots head, torso, feet, fx; `models.ts:32` five poses, flee-react and win-dance fall back to run |
| HUD (MVP 8) | `ui.ts:40-59`: role, time, distance, coins, danger meter, gap. Seen in browser |
| Files under 250 lines | Largest: `tests/game.test.ts` 163, `models.ts` 145 |
| No `any` | `grep -nw any` over `src` and `tests`: no match; no `@ts-` comments |
| Runtime dependencies | `package.json`: only `three` |
| Terminology, no "ghost" | `grep -rni ghost` (excluding `node_modules`, `.git`): only `ghostwhite`, a CSS colour name inside the bundled three.js in `game/dist` and `releases/TagChain.html`, plus this audit prompt. None in source or docs |
| `releases/TagChain.zip` matches `game/` | `diff -r` of `src`, `tests`, `README.md`: identical |

## Findings

| ID | Requirement (source) | Status | Evidence | Severity | Fix size |
|----|----------------------|--------|----------|----------|----------|
| F-01 | Camera triggers and 8 s cooldown (prompts/mvp-astra-6.3.md, MVP scope 6) | pass | **Pre-filled evidence corrected:** `tests/game.test.ts` has 12 tests, not 8, and five of them cover `CameraDirector`: `game.test.ts:97-111` (special obstacle event from a real `step`) and `:112-141` (all trigger types, 7.99 s no retrigger, 8.01 s retrigger, eased angle, scale 0.25, reduce on, chaser role). A scratch test also feeds real `step()` events into the director: special cleared, 3 m collision drop and the 2.1 m close-in each trigger it. Browser: orbits observed more than 8 s apart, none with reduce on | — | — |
| F-02 | No real insignia on characters (docs/concept.md, Characters) | fail (visual) | `models.ts:98-101` adds a blue (`0x1374ea`) over yellow (`0xffd632`) patch to each chaser sleeve: a Ukrainian flag on a military-style uniform. Visible in the menu screenshot. The white mark on the cap front (`models.ts:58`) is shared with the runner and reads as a logo. Owner decision: remove the patch or keep it on purpose | minor | S |
| F-03a | README guide: add a cosmetic in 3 steps or fewer, no core file (acceptance) | pass | Followed literally in a scratch copy: new `src/berry.ts`, plus import, register and `defaults.cap = 'berry'` in `content.ts` (the registration file). `tsc`, 12/12 tests and build pass; new recordings carry `cap: 'berry'` and `load()` resolves the tint. Side effect not stated in the guide: changing `defaults` also re-dresses all five scripted recordings | — | — |
| F-03b | README guide: add a city map theme in 4 steps or fewer, no core file (acceptance) | fail | Followed literally: compiles, tests and build pass, but step 4 edits `config.ts:4` (`authorTheme`) and both tables in `strings.ts:7,36`, which are core files. The title city is a fixed string, not derived from the theme, so it shows the author's city while the street comes from the opponent's city. Following this guide also triggers F-06 | major | M |
| F-03c | README guide: swap in a remote store in 3 steps or fewer (acceptance) | partial | Step 1 says to "supply scripted recordings when the remote list is empty", but `scripted()` is not exported (`recordings.ts:45`); importing it fails with `TS2459`. It works without core edits only through a workaround: a `LocalRecordingStore` on in-memory storage as the fallback. Step 2 says "validate incoming JSON", but no validator exists and `migrate` does no shape check. With the workaround: 2 files (`remote.ts` new, one line in `main.ts:11`), `tsc` and build pass | minor | S |
| F-04 | Slow motion slows the simulation but not the cooldown (`main.ts:86-91`) | pass | Simulation ticks scale with `director.scale`. The cooldown and orbit length use real `dt` (`camera.ts:23-25`). Inputs are stamped with the simulation tick (`main.ts:67`), so the recording does not depend on frame timing. Browser run 1 (motion on, orbits observed) replays in Node to the same `runner@3600`. A catch during an orbit ends the simulation, and the orbit finishes before the result screen (`main.ts:93`), as the README states | — | — |
| F-05 | 60 fps on a physical phone (MVP 7) | unverified | Needs a real device. Headless SwiftShader numbers do not count | minor | L |
| F-06 | A recording replays on the course it was played on (MVP 3-4, city maps roadmap) | fail (latent) | A recording stores the **author's** `mapThemeId` (`recordings.ts:27-28`), but the author played on the **opponent's** course (`main.ts:37`). `course()` picks obstacle types from `theme.weights` (`simulation.ts:17-26`), so a later replay uses a different course. Scratch test: register a second theme with different weights; a runner who jumps and slides correctly on the Kyiv course ends at z = 653.0; the same inputs replayed on its own `mapThemeId` course end at z = 608.0, 45 m (15 extra collisions) short. Not visible with one city; occurs as soon as F-03b is followed. Existing test `game.test.ts:151-163` reuses identical weights, which hides it. See contradiction 1 | major | M |
| F-07 | Catch rule vs collision setback (docs/concept.md, Outcome rules) | fail (edge case) | A runner collision moves the runner back 3 m in one tick (`simulation.ts:66`). If the gap was between 1.15 and about 1.85 m, the runner lands behind the chaser without ever being within 1.15 m at a tick boundary. Scratch test: runner 10.0, chaser 8.5, same lane, runner hits a box: runner 7.18, chaser 8.69, no catch. The chaser is then ahead and faster, so the runner wins at the timer. Spec-literal, but probably not intended. See contradiction 2 | minor | S |
| F-08 | Chaser role is winnable (MVP 1, design) | fail (balance) | Speeds 11 vs 11.1 m/s and lead 8 m (`config.ts:6,8,9`): in 60 s the chaser closes 6 m, less than the 6.85 m needed. A runner that never collides cannot be caught. In the scratch matchups, chasers caught the bots only because the bots skip every 4th row (`config.ts:18`). Owner decision on tuning | minor | S |
| F-09 | Store stays usable with bad stored data (MVP 5) | fail | `LocalRecordingStore.saved()` parses and migrates the whole array (`recordings.ts:79-82`). One newer-version record (e.g. after a v2 rollback) or corrupt JSON makes `pickOpponent` and `save` throw. Every start then shows "Recording unavailable" (`main.ts:41-43`) and the scripted recordings become unreachable until storage is cleared. Scratch test confirms all three rejections | minor | S |
| F-10 | No hardcoded UI text (MVP 9, acceptance) | fail (minor) | Words all come from `strings.ts`, but separators and symbols are inline: `ui.ts:22` `' • '`, `ui.ts:52` `'  🟡 '`, `ui.ts:74` `　•　`. The city label (`strings.ts:7,36`) is a fixed string rather than derived from the theme (see F-03b) | minor | S |
| F-11 | JSDoc on exports (CONSTRAINTS) | fail (minor) | Every top-level export has JSDoc. Public members of exported classes do not: `types.ts:35,40` (`Bus.on`, `emit`), `registry.ts:5,9`, `camera.ts:8,23,27,30,34`, `models.ts:8,16` | minor | S |
| F-12 | Characters: new content = one definition file + one register line (CONSTRAINTS) | fail (by design, documented) | `Character.id` is typed `Role` (`registry.ts:40`), so only `runner` and `chaser` can be registered; the README says the two role IDs are fixed. Appearance changes go through cosmetics instead. See contradiction 3 | minor | M |

## Acceptance checklist status (docs/acceptance.md)

| Item | Status |
|------|--------|
| `npm install && npm run dev` starts the game | pass |
| `npm test` passes | pass (12/12) |
| Playable as runner on first launch | pass |
| Playable as chaser on first launch | pass (see F-08 on balance) |
| A finished run is saved and usable as an opponent | pass |
| Slow-motion 360 effect on all three triggers, 8 s cooldown | pass (F-01) |
| Reduce camera motion disables the effect | pass |
| All UI text from uk and en tables | fail, minor (F-10) |
| Add a cosmetic per README, no core file | pass (F-03a) |
| Add a city map theme per README, no core file | fail (F-03b, F-06) |
| Swap in a remote store per README | partial (F-03c) |
| Recording format has `v`, `cityId`, `mapThemeId`, `cosmetics` | pass |
| Simulation deterministic | pass |

## Contradictions and better-than-spec choices

1. **Author city vs course city (F-06).** The spec makes each recording carry its author's city and takes the run's theme from the opponent's recording. But both actors share one course, and the opponent's inputs are only valid on the course they were recorded on, which was their own opponent's. So the course must stay fixed along the whole chain (the root's theme weights), and only the visuals can travel across cities. Options: (a) carry the course theme separately, e.g. copy a `courseThemeId` from the opponent, with visuals from `mapThemeId`; (b) make `course()` ignore theme weights and let a theme change only art. Both change the recording contract or published course generation, so the owner should choose before Phase 2.
2. **Tick-sampled catch vs 3 m setback (F-07).** The rule "same lane and |dz| < 1.15 on the same tick" lets a setback skip past the chaser. Options: treat a sign change of `runner.z - chaser.z` in the same lane as a catch, or keep the literal rule.
3. **Character registry (F-12).** The spec asks for a Character registry where new content is one file plus one register line, and also fixes two roles. v1 keys characters by role. This is a reasonable MVP choice because cosmetics carry appearance, but the spec item is not met literally.
4. **"No core file" for a new city.** Something must name the local player's home city. v1 puts it in `config.ts`. A home theme chosen in `content.ts`, the registration file, would satisfy the guide.
5. **Better than spec, keep:** `step()` returns events instead of emitting during the tick, so it stays pure and subscribers cannot change a tick. Scripted recordings are generated at runtime from the physics, so they cannot drift from it. The cooldown runs in real time, which suits a presentation effect (the spec does not say which clock). The store takes injected storage, so it is testable.
6. **Notes, no change proposed:** every link inherits the root seed (`recordings.ts:26`), so a local chain only ever uses the five bot seeds (13, 27, 42, 56, 89). The rating argument is always 1000 (`main.ts:32`, `config.ts:21`), so nearest-rating selection has no effect yet.

## Proposed patch plan

Fix blockers and majors first. There are no blockers. Each commit adds a test that fails before the fix.

| Commit | Finding IDs | Notes |
|--------|-------------|-------|
| 1 | F-06 | Needs the owner's choice from contradiction 1. Test: two themes with different weights; a recording authored on the opponent's course replays to the same state. Update the cross-city test at `game.test.ts:151-163` to use different weights |
| 2 | F-03b, F-10 (city label) | Move the home-theme choice out of `config.ts` and derive the city label from the theme's `cityId` through the string tables; rewrite README guide 2 and re-run all three guides literally |
| 3 | F-03c, F-09 | Export the scripted recordings for other stores; skip (not throw on) invalid stored records; add a shape check next to `migrate`; update README guide 3 |
| 4 (if approved) | F-10, F-11 | Move separators and the coin symbol into `strings.ts`; add JSDoc to public class members |
| 5 (owner decision) | F-02, F-07, F-08 | Remove the sleeve patch; catch-on-crossing rule; tune speed or lead so a clean runner can be caught |
| — | F-05 | Not patchable here; needs a physical phone check |

## Phase 2 results

| ID | Status after patch | Test added | Before / after evidence |
|----|--------------------|------------|-------------------------|
