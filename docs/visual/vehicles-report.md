# In-game vehicles, proportions round · base 343e2d8
Owner, phone, second round: "the height of all cars is still not right; the shape is not right either".
## Cause
`size()` in `src/visual/fleet.ts` scaled the 4.47 m model to the simulation's 2.22 to 2.52 m road footprint in length but to 1.36 to 1.62 m in height: length scale 0.50 to 0.57 of the height scale, a half-length toy beside 1.75 m people.
## Fix (visual only; `simulation.ts`, footprints, positions and timing unchanged)
Near-uniform scale to real sizes, length scale at least 0.84 of the height scale (hatch 0.85 to 0.87, SUV 0.84 to 0.86, sedan 0.94 to 0.96):
| Type | Length m | Body width m | Height m |
|---|---:|---:|---:|
| hatch | 2.22 → 3.95 | 1.32 → 1.72 | 1.44 → 1.42 |
| sedan | 2.52 → 4.30 | 1.38 → 1.76 | 1.36 → 1.40 |
| estate | 2.52 → 4.30 | 1.40 → 1.76 | 1.42 → 1.46 |
| suv | 2.43 → 4.35 | 1.42 → 1.80 | 1.62 → 1.58 |
Old widths included mirrors; new ones are the body. Wheel stretch now 1.05 to 1.19 (was up to 1.35); kept because hatch and SUV still need it. Roof profile kept: it is the hatch, estate and SUV silhouette, not a squash fix. Van unchanged (scale 0.83 / 1 / 0.98, no squash).
## Footprint and overhang
Simulation: a blocking car is a point along the path (hit when the runner passes `item.z` in the car's lane; lane width 2.2 courtyard, 2.35 crossing); old drawn envelope 2.52 by 1.42 m; cross traffic changes lane at the half-lane mark.
Cars that block (cross traffic, parked in a courtyard lane) are always the hatch (`blocker`): overhang 0.71 m at each end over 2.52 m (other types would be 0.87 to 0.92). Default chosen, owner may veto.
Cost (actors are drawn at their simulated z, `src/render.ts`): a runner who hits passes about 2.0 m into the bumper before the knock-back (was up to 1.26 m), about 11 frames instead of 7 at 11 m/s; after the 3 m knock-back he stands 1.0 m clear (was 1.7 m). A cross car at the half-lane mark, still in the next lane for the simulation, now covers the runner's lane centre by up to 0.78 m (was 0.06 m). Positions and timing not changed. Alternatives for the owner: type variety for cross traffic too (+0.2 m per end), or shorter in-lane cars (length scale under 0.84 of height, the squash again).
Officer behind a parked car: 1.2 m from its rear bumper (was 1.9 m).
Kerb lane 4.75 → 4.6 m so the widest tyre stays 10 cm off the 5.6 m kerb; inner body edge 3.7 m, outer lane edge 3.6 m. Kerb slots 18 m apart, signs at 6.0 m, lamps at 6.1 m: no overlap. Cross road 8 m wide, widest car 2.05 m with mirrors. Pavement road lanes 4.6 m apart, 2.3 m off the pavement kerb. Checked in `tests/vehicles-feedback.test.ts`.
Cars hidden when their centre is within 2.3 m of the camera (was 1.7 m) so the camera never sits inside a longer car.
## Captures
[Captures](vehicles/) regenerated, tools/shots.mjs vehicles, seed 3, 390 × 780 at DPR 2, Medium and Max: kerb, kerb-side, cross-left/right a/b, parked-0/2/3/5, crossing, van, shade (pavement road), sun. Wheels on the road at the crossing, the kerb and the pavement road (`lift(d) - 0.15`).
## Tests
Vitest 129/129 (16 files). Changed: `tests/fleet.test.ts` envelope test asserted the old 2.52 by 1.42 m drawn size; it now asserts each type's real length, centring within 10 cm and width within a lane. Added one proportions and clearance test in `tests/vehicles-feedback.test.ts`.
## Budget, `npm run check:budget`, SwiftShader
Scene triangles 14,398 / 37,190 / 87,506 and calls 12 / 24 / 26 (Lite / Medium / Max), unchanged. Package KB 166.6 / 2918.3 / 2918.3. Retained growth after warmup 608.2 / 724.6 / 436.5 KB of 1024 (varies run to run: 623.1 Medium and 580.4 Max on an earlier run). Software p95 17.0 / 33.5 / 55.7 ms informational. No limit changed.
Not verified: how the cars feel on a phone, the hit overlap in play. Owner phone check required. No merge.

# Earlier round: owner feedback fixes · base b655f9e
Medium and Max draw crossing, road, blocking-parked and now kerb-parked cars with the fleet; the van keeps its door. Lite keeps boxes.
## Cross traffic too low
Heading and wheel roll were already right: the model faces -z (head lamps at z -2.19), each car moves towards its front in both directions.
Cause: `size()` scaled height by 0.79 to 1.04, so cars stood 1.10 to 1.45 m tall beside full-size people (the old box was 1.48).
Fix: street-scale heights 1.36 to 1.62 m; wheels stretch along the car up to 1.35 about the axle (arch limit), staying near round. Tyre bottom at road level for every type.
Footprint unchanged: length and width envelope tests pass as before.
## Every car looked black
Paint attribute is bound per instance (probe: `carPaint` at location 8, 13 of 16 attribute slots). SwiftShader shows the paints.
Cause 1: six of sixteen paints were near-black in linear light (luminance under 0.08).
Cause 2: paint metalness 0.45 without a reflection map (game street cars have none) dims body colour.
Fix: one dark scheme on sedan and SUV only (2 of 16); new blue, green, yellow and lighter reds. Paint metalness × 0.2 in the fleet shader.
Not proven: the phone rendering black. No phone GPU cause was found. The owner must check this on a phone.
## Kerb-parked cars
`kerbCars` in `scenery.ts` holds the slot rule. Lite still bakes boxes. Medium and Max draw fleet cars from `crowd.ts`.
Type and paint come from the seed and a negative key per slot. Cars face their side's traffic, nearest first, from 6 m behind to 70 m ahead.
Placement is computed per section and per half-section bend frame, not per frame. Kerb cars fill the room left by blocking cars.
Caps: 10 Medium, 6 Max, 16-car batch. Worst-case kerb load: 13,660 Medium, 40,056 Max triangles. Draw calls are constant.
Before fleet warm-up, kerb cars draw as crowd boxes like other vehicles.
## Captures
[Captures](vehicles/), tools/shots.mjs vehicles, seed 3, 390 × 780 at DPR 2: `kerb`, `kerb-side`, `cross-right-a/b`, `cross-left-a/b` (6 ticks apart), parked, crossing, van, shade and sun on Medium and Max.
## Tests
At that round "Vitest 128/128" (16 files). Added six tests in `tests/vehicles-feedback.test.ts`; none changed:
- model front and lamps;
- heading and roll for cross traffic in both directions and road traffic in both lanes, including after a bend;
- street height and round wheels;
- kerb seeding and tier caps, nearest first, absent from Lite's fleet path;
- capacity and constant draw calls;
- paint share and dark limit.
## Budget, `npm run check:budget`, SwiftShader
| | Lite | Medium | Max |
|---|---:|---:|---:|
| Scene triangles b655f9e report → now | 14,398 → 14,398 | 37,358 → 37,190 | 84,488 → 87,506 |
| Scene calls | 12 → 12 | 24 → 24 | 26 → 26 |
| Package KB | 166.1 → 166.6 | 2917.8 → 2918.3 | 2917.8 → 2918.3 |
| Retained growth after warmup KB (limit 1024) | 466.0 | 475.7 | 241.5 |
Peak captured: Max kerb-side 90,584 triangles. Software p95 ms 16.9 / 32.3 / 55.1 is informational; Medium and Max exceed target. No limit changed.
Box vehicles on Medium and Max now appear only for about a second before fleet warm-up, then the fleet replaces them.
Not verified: phone colour and height feel, kerb density, first-frame pop-in, frame time and heat. Owner phone check required. No merge.
