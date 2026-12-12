# Gameplay v3 · Step 1 · Draft
**Blocked on Medium and Max frame times and character realism.** No thresholds relaxed.
Street, Pavement, Crossing and Turn use a seeded three-section window with advance signs and curved camera motion.
Elapsed clock, 108,000-tick cap, shared wallet, v3 delta inputs, city-1 set, v2 pair playback.
Added portrait and cloth sheets, rigid animation, near and far pedestrians, Auto and three manual quality settings.
[Phone views and orbit traces](https://github.com/trionis-dev/Tag-chain/tree/the agent-gameplay-v3/docs/v3) include 14 pose captures and both 360° orbits.
## One clean pass
npm ci, tsc --noEmit, Vitest 41/41 and production build passed. npm run budget exited 1 on two frame checks.
The 30-minute input fixture used 1,843 bytes for 684 actions and reproduced the complete final state.
New tests cover each type, pool reuse, order, v2 and v3 playback, cap, compression, pose timing and Auto recovery.
Existing timing and scripted v2 scenarios use a compatibility adapter that retains the original 2,400-tick assertions.
Migration test rejects v4 now that v3 is supported.
Corrupt storage test uses the active v3 key and a v4 fixture.
Detection test expects Medium until promotion has measured evidence.
Setting persistence test uses Max in place of High.
Obsolete course test checks the legacy reader and current fallback recordings.
## Measurements
Chromium SwiftShader, 390 × 780. Columns show package KiB, decoded MiB, estimated total MiB, peak calls and triangles, median/p95 ms, heap growth KiB.
| Tier | Package | Decoded | Total | Calls | Triangles | Frame | Growth |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lite | 150.5 | 1 | 43.2 | 13 | 11,646 | 16.7 / 17.0 | 550.2 |
| Medium | 957 | 32.7 | 106.4 | 21 | 13,022 | 16.8 / **21.1** | 756.0 |
| Max | 957 | 32.7 | 106.5 | 21 | 17,462 | 25.9 / **32.4** | 819.4 |
First menu 150.5 KiB gzip vs 132.9. Photo theme 570 vs 501 KiB, characters 236.5 vs 73 KiB, site 1.65 vs 1.39 MiB.
Medium previously used 43 calls and about 20k triangles. Its p95 target and Max's are 16.7 ms.
Per tier, accelerated 30-minute browser simulation sampled at boundaries. 50 completed matches, zero residual canvases. Growth compares GC after runs 5 and 50.
500 seeds, 27,721 streets, 23,268 pavements, 18,279 crossings, 22,732 turns. Boundary, spacing and officer warning checks passed.
6% missed decisions gave a 134 s median, 484 s mean, 14 median sections. Expert median 1,388 s over 20 seeds.
Clean 40 s comparison windows yielded 2–3 bundles and first payment after 4–5 windows. Actual matches vary.
## Assumptions and open items
The brief assigns Courtyard, Park and Underpass to step 2. Catches may interrupt bends. The maximum clean distance ends on a straight.
The optional caught storyboard was omitted for art budget. The main rigs and especially the crowd still read as stylized.
Lite uses flat colours. New generated sheets require owner licence review. No reference originals ship.
Package and texture sizes are calculated upper bounds. GPU memory is estimated. No physical phone, thermal or Telegram validation.
