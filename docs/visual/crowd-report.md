# Street crowd · b655f9e → c24db8e
Medium and Max reuse four procedural outfits, the shared rig, gaze and running cadence.
An ankle solve in game/src/visual/pedestrians.ts drives stance from distance. Body and head
batches use actor tiles after texture upload and shader compilation. No simulation edits.
Max uses human() detail 1. The photo preview actually uses separate 7,431-triangle
pedestrians. Seven would cost 52,017 triangles before scenery. Those models are not done.
Medium keeps 7 within 14 m, Max 5 within 25 m. Others use the original figures. Up to five added calls.
Per person including head, woman/officer/grandmother/runner, before warning cues
- Lite unchanged, 84 far or 70 for a near head plus 12 per block.
- Medium 1,185 / 1,134 / 1,164 / 1,110. Max 2,588 / 2,588 / 2,560 / 2,592.

## Verification · city-5, 390 × 780, software rendering
Clean install, types, 130/130 tests, build, image, privacy and report checks passed.
Eight additions in src/visual/pedestrians.test.ts. No existing tests changed.
- Planted sole vertices must stay within 1 cm of their initial position and ground.
- One and five copies use the same two meshes for each outfit.
- Blocker vertices must fit the narrowest lane around the displayed centre.
- Repeating a seed reproduces the pose after another person uses the rig.
- Lite retains its original geometry and ignores injected batches.
- Disposal releases rigs, textures, meshes, geometry and materials.
- Check warmup fallback, both distance boundaries and gaze direction.
- Seed 56 pavement checks the 10 m lateral cutoff leaves a slot for a near walker.
Seed 56 chaser, tick 0, first gameplay canvas matched by hash on all tiers.
First-load KB 166.1 → 166.7. Package KB 166.1/2917.8/2917.8 → 166.7/2918.5/2918.5.
Allow 10.4 KB more for lazy crowd code. Stopped detail at the Lite geometry and Medium size margins.
Peaks Lite/Medium/Max, triangles 14398/37358/84488 → 14398/38264/92912. Calls 12/24/26 → 12/26/31.
Max dropped from 102524 to 92912 against the shared 100000 limit. No limits changed.
Retained KB after warmup, baseline 298.4/-25.9/196.3. All three final checks passed.
398.5/679.7/421.6 · 360.8/107.6/375.6 · 316.2/698.5/383.3. Limit 1024 KB per tier.
Software p95 ms 22.3/87.7/90.1 · 20.4/60.1/76.5 · 28.7/32.1/51.6. Medium and Max exceeded targets.
[Ten captures](crowd/) use the game capture script with custom distance/tick/angle inputs.
Pavement 1104/100/5.74, officer 331.8/1517/0.12, grandmother 407.4/2188/0.48,
sun 1102/50/0.54, shade 2089.5/10963/0.12. Paused poses show the lane. Live collision unverified.
## Limits and owner review
The logical lane changes nine ticks before the visible slide ends (world.ts). Strict
destination containment during that move conflicts with keeping existing positions.
Baseline orbit check failed on the chaser. camera.ts permits only runner orbits.
Unverified — sustained phone 60 fps at 1.25×, low frames, variance, heat, allocations,
foot slip in bends or ramps, and CI. No preview deployed. Owner review of motion pending.
