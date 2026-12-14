# In-game vehicles · base 1dc0440
Medium and Max reuse the preview geometry for parked cars, crossing traffic and the sliding van. Lite retains boxes.
Four seeded paints per profile, rolling wheels, actor shade and contact shadows. Cars share one body material per tier. The van needs different panel data and Max has separate glass.
[16 game captures](vehicles/) show four parked profiles at separate locations (81 m spacing), crossing, open door, shade and sun on each tier.
Collision uses lanes and ticks. We fit the previous car and van rectangles without changing timing or routes.
Install, types, build, image, privacy and report checks passed. 15 files, 122 tests passed. Eight new tests follow. No existing tests changed.
- Seed and item selection checks repeatability across draw orders.
- Lite loading checks that the new fleet stays out of Lite.
- Medium bounds check all profiles and rotated glass against the car envelope.
- Max bounds check the more detailed geometry and glass against the same envelope.
- Medium batch and disposal check guards constant calls and resource release.
- Max batch and disposal check includes the extra glass passes.
- Medium van check covers door timing and clearance on both sides.
- Max van check covers door timing and clearance with detailed geometry.

## Previous street report → vehicle build, Lite / Medium / Max
Peak triangles 14,398 / 32,326 / 55,300 → 14,398 / 37,358 / 84,488. Calls 12 / 20 / 21 → 12 / 24 / 26.
Each hatch, sedan, estate and SUV uses 1,364 Medium or 6,674 Max triangles. Van with door uses 1,334 or 6,180. Add two per shadow.
Package KB 165.8 / 2917.6 / 2917.6 → 166.1 / 2917.8 / 2917.8. Allow an extra 14.94 KB compressed for lazy vehicle chunks on Medium and Max.
Tier texture KB unchanged at 1024 / 114705.3 / 114705.3. Decoded Medium with mipmaps 38246.7 KB. Two generated shadow maps add about 85 KB outside asset totals.
Previous retained KB by run 329.8 / 784.7 / 528.3, 87.9 / 422.7 / 783.9, 376.8 / 829.1 / 873.9.
New retained readings in run order, three rows per run
```
│ 72      │ 'lite retained growth after warmup'                  │ '383.9 KB'    │ '1024.0 KB'   │ 'yes' │
│ 94      │ 'medium retained growth after warmup'                │ '765.5 KB'    │ '1024.0 KB'   │ 'yes' │
│ 116     │ 'max retained growth after warmup'                   │ '402.7 KB'    │ '1024.0 KB'   │ 'yes' │
│ 72      │ 'lite retained growth after warmup'                  │ '379.5 KB'    │ '1024.0 KB'   │ 'yes' │
│ 94      │ 'medium retained growth after warmup'                │ '346.0 KB'    │ '1024.0 KB'   │ 'yes' │
│ 116     │ 'max retained growth after warmup'                   │ '291.2 KB'    │ '1024.0 KB'   │ 'yes' │
│ 72      │ 'lite retained growth after warmup'                  │ '389.3 KB'    │ '1024.0 KB'   │ 'yes' │
│ 94      │ 'medium retained growth after warmup'                │ '88.1 KB'     │ '1024.0 KB'   │ 'yes' │
│ 116     │ 'max retained growth after warmup'                   │ '782.5 KB'    │ '1024.0 KB'   │ 'yes' │
```
All three runs passed hard limits. Software p95 exceeded targets on Medium and Max each time and Lite once. Captures overlapped run one.
Optional types deferred under the 10% rule for Medium package and Lite geometry. No limits changed.
Owner review needed for silhouettes and colours. Unverified on device: first frame, wheel motion, sustained 60 fps at 1.25×, heat and pixel cost.
