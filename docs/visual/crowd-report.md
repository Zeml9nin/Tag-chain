# Street crowd, near quality · c78aa9c → fix/near-crowd-quality
Visual only: no simulation edits. Lite unchanged. Near batch: Medium 7 within 14 m, Max 5 within 25 m.
1. Officer: near officers wear the chaser's pixel-pattern cloth (shipped `cloth` texture, map 2) on coat,
   sleeves, trousers and cap, dark belt and boots; no sleeve patch, no emblem. On Medium and Max every
   officer (far figures too) now uses the same uniform palette and cap so the officer reads at all distances.
2. Standing: feet flat (soles within 1 cm of the ground), arms hang relaxed, gentle sway. Every near person
   gets an instanced contact patch (radial alpha, no texture, no depth write) like the other actors.
3. Textures: atlas, not procedural. All four outfits sample textures already loaded on Medium/Max:
   `photo.cast` fabric atlas (coats, trousers, scarves), `cloth` (uniform), `photo.faces` (faces merged
   into the body mesh). No new files, no new downloads. Procedural noise would add shader cost and
   would not match the far figures, which already use the same cast cells.
4. Far/near switch: near figures take the far figure's coat, trouser and head cells and colours from the
   cast table (`faceOf`, `cellIndex` in skins/cast.ts); far figures were matched to the near height.
   Near slots go to the nearest people in view (previous-frame distances), patches fade at the edge.
Jogger: grey hood and leggings, white shoes, no cap; distinct from the hero runner.
Draw calls of the crowd: 4 bodies + 1 head batch → 4 bodies (heads merged) + 1 patch batch = 5, unchanged.

## Verification · city-5, 390 × 780, software rendering
Types, Vitest 143/143, build, image, privacy and report checks passed on this tree.
Five tests added in src/visual/pedestrians.test.ts, none changed: flat feet and relaxed arms; one contact
patch per person; near walker in far colours and cells; photo officers in the pixel uniform (Lite not);
nearest people get the near slots.
check:budget twice on this tree, base c78aa9c measured the same day with the same tool:
peaks Lite/Medium/Max triangles 14398/38010/95942 → 14398/38140/95842; calls 12/27/31 → 12/27/31.
Max is below the shared 100000 limit and below the same-day base. No limits changed.
Package KB Lite/Medium 167.3/2919.1 → 167.8/2919.5. Retained KB per tier, runs 1 · 2:
505.0/754.3/837.8 · 383.1/258.1/527.6 (base 395.1/758.4/886.0). Limit 1024 KB per tier.
Software p95 ms Medium/Max 49.3/57.2 · 36.3/61.8, over target; informational, not a phone.
Captures in [crowd/](crowd/) by tools/shots.mjs crowd mode (distance/tick/angle in the script):
officer 370/1500, officer-close 374.5/1500, boundary-far/near 363.8/364.2 (Medium), 352.8/353.2 (Max),
grandmother 407.4/2188, pavement 1104/100, jogger 1104/382. Old ten captures replaced.
Per capture, before → after (calls/triangles): Medium officer 24/32669 → 24/32675, jogger 25/36467 → 25/36595;
Max boundary-near 27/96832 → 27/96902, officer 28/83808 → 27/83754.

## Assumptions
- All officers wear the uniform on Medium/Max (some were plain clothes before). Lite keeps the old look.
- Faces stay at the atlas resolution; close up they read as soft portraits, not detailed faces.

## Not verified
Phone frame time and feel, CI, preview deployment, owner playtest. Software frame time is informational.
