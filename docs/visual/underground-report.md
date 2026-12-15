# Underground variants · arcade, underpass-turn, concourse · base 646b391
Three new route types below street level, registered in `segments` (`game/src/routes.ts`), `places` (`places.ts`) and `tileLights` (`visual/tiles.ts`), built by new builders in `scenery.ts` (`deep`, `arcade`, `bentUnderpass`, `concourse`; fixtures in `visual/underground.ts`). No released set uses them; `undergroundWeights` holds the suggested weights for a new set.
- **arcade** (width 1.9, crowd 2, cash 1.4): polished stone floor, tiled ceiling with two cool strip lines, shop fronts on both walls (shops sheet on an unlit material, so windows glow warm) under coloured fascia bands, closed shutters, square columns, flower stalls and magazine stands (no lettering). Entry: canopy frame with the existing МАГАЗИН sign from the facade atlas. Brighter, cooler tunnel light (base 0.2, centre band 0.66, pools 0.97).
- **underpass-turn** (width 1.8, bend): the underpass along a turn's 90° arc. Sea-green tiles under an ochre stripe, lamps across the path, glowing wall lamps and chevron boards on the outer wall. The exit is not visible from the entry. Entry: blue board with an arrow. The sign reads "Underpass, left/right" (`strings.ts`, `ui.ts`).
- **concourse** (width 2.2, crowd 2, cash 1.3): a 14.8 m hall, 4.2 m high, floor at −4.4 m. Darker stone under the lanes, column rows with capitals and cross beams beside the lanes, strip lights over lanes and aisles, booths, benches and plain hanging boards. Daylight from the stairs up reaches 30 m into the hall. Entry: stone portal with two lamps.
Lite: the same shapes in flat colours. Lite views of the existing types are pixel-identical to 646b391 (7 `routes/lite-*` captures, default `shots.mjs` mode, compared byte for byte). The menu differs only where the title figures animate.

## Captures (`tools/shots.mjs … underground`, 390 × 780 at DPR 2, SwiftShader)
[underground/](underground/): `<tier>-<type>-{approach,entry,middle|bend|bend-late,exit}.jpg`, 39 files for lite, medium and max. I looked at every one. Worth a look: `max-arcade-middle`, `medium-underpass-turn-bend`, `max-concourse-exit`, `medium-arcade-approach`.

## Verification (head of `feat/underground-variants`)
`npm ci`, `npx tsc --noEmit`, `npm test` (18 files, Vitest 149/149), `npm run build`, `check:images`, `check:privacy`, `check:report`. `check:budget` was run twice and passed both times. Only the SwiftShader p95 frame time was over, and that row is informational.
| Run | Retained KB Lite / Medium / Max (limit 1,024) |
|---|---|
| 1 | 607.0 / 913.8 / 846.4 |
| 2 | 967.7 / 686.9 / 721.9 |
Medium package 2,925.4 of 3,072 KB (was 2,922.0). Calls / triangles per type, the same in both runs:
| Type | Lite (30 / 15,000) | Medium (80 / 60,000) | Max (150) |
|---|---|---|---|
| arcade | 11 / 10,998 | 23 / 26,106 | 28 / 72,518 |
| underpass-turn | 11 / 9,496 | 23 / 25,662 | 25 / 69,312 |
| concourse | 11 / 10,342 | 24 / 27,872 | 26 / 72,610 |
| underpass (reference) | 12 / 12,472 | 27 / 34,057 | 28 / 61,796 |
Tests: `tests/underground.test.ts` added (5 tests): registration, place, light and sign; no released set draws the new types; stairs and camera; fixtures and built lite geometry out of the lanes and off the walkers; bend continuity with exit hidden; tunnel bake. No existing test changed. `tools/budget.mjs`: three type rows added, plus samples from the capture-only `debug.underground` hook. No limit changed.

## Assumptions
- "Columns between the lanes" became column rows flanking the lane band. Runners cross the gaps between lanes, so nothing stands there.
- Tile tunnel mode now carries the bore half-width per type (`tileMode`), and the light layer holds 2,400 vertices (was 1,200, CPU buffer only). The underpass values are unchanged.
- The capture override (`debug.preview` in `endurance.ts`) is debug-only and patches the live route instance.

## Not verified / owner decisions
- Phone feel and 2-second recognition (no preview address for this branch).
- The simulation slows both roles on stairs only for `underpass` (`simulation.ts`, not touched). The new types have stairs but no slowdown. City-6 needs a decision.
- `turn` and `underpass-turn` must not be adjacent in a set: `path.frame` shows one bend at a time.
- Max arcade and concourse peak at about 72,600 triangles, near the 75,000 target. The peak is at the exit, where the street shows.
