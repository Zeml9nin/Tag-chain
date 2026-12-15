# Street light on every route type · local verification · base f62d7c3, code c92b47c
Before (code at f62d7c3; baseline captures made locally, not committed): tiles lit street, pavement and crossing only. Turn, courtyard, park and underpass returned weight 0 (`section()` in `src/visual/tiles.ts`, old `tests/tiles.test.ts`) and looked flat. A street ending in shade cut off hard against them.
After: all seven types are lit on Medium and Max through the `tileLights` registry in `tiles.ts`. The same three R8 targets (288 × 864) are used, so no render target was added.
- Turn: the shader inverts the bend of `path.frame`, so the tile follows the arc. Each tile also covers 16 m before its section, which means shade cast back over a border continues. Wall shade overlaps by 0.3 m so filtered edges leave no lit line.
- Courtyard: the walls and end buildings shade the yard. One low block on the left (medium and max only) lets in a sun patch.
- Park: soft crown shade (a gradient blob) from the trees beside the path.
- Underpass: below street level the tile is dark, with warm lamp pools and daylight down both stairs. Actors (heroes, crowd, pedestrians, vehicles, props) scale all their light by the same tile per vertex. Tube lights keep their own unlit material.
Lite: these captures are pixel-identical before and after: lite street, park, underpass and crossing at the same distances. They include the first gameplay canvas.

## Captures (`tools/shots.mjs … light`, 390 × 780 at DPR 2, SwiftShader)
[routes-light/](routes-light/): `<tier>-{street,pavement,crossing,crossing-seam,turn-entry,turn-bend,turn-exit,courtyard,courtyard-gate,park,park-seam,underpass-entry,underpass-middle,underpass-exit}.jpg` for medium and max. I looked at every one.

## Verification
`npm ci`, `npx tsc --noEmit`, `npm test` (17 files, Vitest 139/139), `npm run build`, `check:images`, `check:privacy` and `check:report` passed. `check:budget` passed three times. In each run only the SwiftShader p95 frame time was over, and that row is informational.
| Run | Retained KB Lite / Medium / Max (limit 1,024) | p95 ms Lite / Medium / Max (SwiftShader, informational) |
|---|---|---|
| 1 | 466.3 / 637.5 / 506.0 | 17.1 / 48.4 / 81.3 |
| 2 | 474.1 / 936.0 / 789.1 | 18.0 / 45.4 / 59.3 |
| 3 | 403.6 / 768.9 / 682.9 | 17.6 / 39.5 / 68.0 |
Medium package 2,919.2 of 3,072 KB (was 2,919.0). Medium textures 114,705.3 of 196,608 KB.
Budget run 1, calls / triangles per route type, medium (cap 80 / 60,000) | max (cap 150):
| Type | Medium | Max |
|---|---|---|
| street | 25 / 37,949 | 27 / 95,942 |
| pavement | 26 / 38,096 | 28 / 92,880 |
| turn | 27 / 36,773 | 30 / 95,652 |
| crossing | 26 / 31,567 | 31 / 72,154 |
| courtyard | 25 / 29,447 | 29 / 69,218 |
| park | 23 / 29,105 | 25 / 56,786 |
| underpass | 26 / 29,871 | 27 / 61,130 |
Tests: one changed in `tests/tiles.test.ts`. It now expects an unknown type, not turn, courtyard, underpass and park, to stay unlit, because those types are now lit. Two tests were added: registry coverage and lighting per type; and the tunnel bake, the margin and the culling of crown shade.

## Assumptions
- Light stays relative to the street, as on the existing street: it does not turn with the world in bends.
- Courtyard opening: the left block 48–60 m in has its ground floor only, on medium and max.
- Paint (kerbs, markings) and the lit boxes and walls now follow the tiles on medium and max, street included.

## Not verified
Phone frame time, heat and feel; recognition of each type within 2 s (owner playtest on a preview address; none exists for this branch). Park crown shade is soft and may read as too faint on a phone. Only the SwiftShader captures above were judged.
