# In-game vehicles, owner feedback fixes · base b655f9e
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
Vitest 128/128 (16 files). Added six tests in `tests/vehicles-feedback.test.ts`; none changed:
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
