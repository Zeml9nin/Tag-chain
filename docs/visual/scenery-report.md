# Scenery placeholders (medium and max)

Branch `fix/scenery-placeholders` from `c78aa9c`. Visual only: `game/src/scenery.ts` (geometry builders and the facade
material) and a `scenery` capture mode in `game/tools/shots.mjs`. Simulation, `tiles.ts`, pedestrians untouched.

## What changed (owner screenshots, ordered by harm)
1. Pale slabs and slivers beyond a crossing: the cause was fog, not missing geometry. The facades fade into the pale
   blue haze (fog 22 to 78 m medium, 104 m max) while the skyline painting behind them is unfogged, so walls 30 to
   80 m away read as blank slabs with sharp roof wedges. Photo facades now take at most half of the haze. Corners are
   closed too: the 12 m facade blocks used to stop up to 6 m short of, or run up to 5 m into, a side street; photo
   tiers now trim each block to end exactly at the side street's own wall (crossings and a turn's van street).
2. Park trees: box stacks replaced by a round trunk and a shaped crown (a dodecahedron pushed in and out, vertex
   colours darker underneath, size and tint varied per tree). Max now has the same three rows as medium (was four)
   to pay for it. The park gate beam is a slim iron arch with a plain green board (no lettering).
3. Round poles and bollards (one instanced six-sided rod), lamps with a dark head and a warm lens, traffic lights with
   a slim head and visor, blue crossing signs with a white rim (plain, no symbol or text). Lit lamp heads of the
   crowd's traffic lights still sit on the new head.
4. Shop awnings: sloped canvas fixed to the wall above the shop window plus a valance, on every shop front.
5. The dark block at the left edge was the pavement lamp pole (12 cm box, navy) passing the camera. It is now a slim
   round graphite pole at the kerb edge with its head over the road; bollards are round.

Lite: unchanged. All 7 lite views of the new capture mode are pixel-identical to `c78aa9c` (same calls and triangles).

## Evidence
- Captures (phone 390x780 at 2x, SwiftShader, real game): `docs/visual/scenery/before/` (c78aa9c) and
  `docs/visual/scenery/after/`, `<tier>-<view>.jpg` for medium and max: crossing-corner, crossing-zebra,
  pavement-to-crossing, park-entrance, park-inside, pavement, pavement-shops. Command:
  `PORT=4391 node tools/shots.mjs <dir> medium,max scenery`.
- Vitest 138/138 (no test changed or added). `tsc --noEmit`, build, check:images, check:privacy pass.
- `npm run check:budget` twice: PASS both times (only the informational SwiftShader frame time is over).

| budget (as printed) | before c78aa9c | after (run 1 / run 2) |
|---|---|---|
| max scene triangles (peak, street) | 95942 | 97976 / 97976 |
| max pavement / park triangles | 92912 / 56586 | 93718 / 58348 |
| medium street / pavement / park triangles | 37777 / 38010 / 29019 | 42259 / 40668 / 31897 |
| scene calls medium / max | 27 / 31 | 28 / 33 |
| medium package | 2919.1 KB | 2921.3 KB |
| retained growth lite / medium / max | 158.8 / 487.4 / 666.0 KB | 472.8 / 814.5 / 583.5; 521.5 / 513.0 / 369.4 KB |

## Not verified
- No phone run and no public preview address for this branch yet; the owner's playtest is still needed.
- Max keeps only about 2,000 triangles of headroom under the 100,000 scene limit.
- The far pavement-side haze on the pavement route (left facades at x = -17) is as before; not touched.
