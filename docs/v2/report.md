# Gameplay v2
40 seconds keeps a clean chase possible at 35.7 s with a 0.15 m/s closing speed. Both opening roles can win by steering and lose when idle.
Officers lean for 0.45 s. A pedestrian clears a lane for 3 s, benefiting the chaser too. Both tiers share the same schedule.
A touch transfers $1,000 if affordable, then doubles the price. Immunity lasts 2 s and the chaser loses 1.5 s of ground.
The local wallet persists. Both authors supply their own starting balance. A Chromium run started at $1,000, ended at $200 and the next chaser started at $200. Legacy storage was unchanged.

## Camera
Chromium on 71958c4 showed no turn for a normal gap change. A catch reached 180° and 0.25× at 0.5 s only for the runner with motion enabled.
The old chaser never subscribed. Emulating OS reduced motion silently checked the setting. The other triggers required a special clearance or unusual gap change.
Both roles now see a 1.6 s orbit for close passes, help, payments and results. The menu explains reduced motion.
Playwright drove frame timestamps without setting the angle. Both roles reached 360° and 0.25×, advancing 33 simulation ticks.
[Runner](runner.csv) · [Chaser](chaser.csv) · [0°](orbit-0.png) · [90°](orbit-90.png) · [180°](orbit-180.png) · [270°](orbit-270.png)

## Verification
Clean npm install from lockfile, strict type check, 31 tests, production build, budget, balance and orbit scripts passed.
200 seeds, minimum/median/maximum 3/3/3 bundles. Perfect steering had zero hits. Idle players were hit on 100% of courses, 5/10/16 hits.
With full clean runs and no spending, 0% could pay after one, two or three runs and 100% after four.
Critical gzip 132.9 KiB, new WebP 63.1 KiB, published site 1,388.7 KiB. Medium budget sample 43 calls and 19,966 triangles. Orbit samples peaked at 47 calls.
New tests cover 50 input round trips, 500 cash caps, 200 clean routes, both roles, stun, payment, immunity, storage and camera events.

## Changed tests
- Determinism uses each recording's starting balance.
- Untouched timeout now checks 2,400 ticks.
- Migration accepts v2 and rejects unsupported versions.
- Clearance now requires a lane change and emits a near miss.
- Four orbit cases cover near misses, two helper types and payment with both roles, new timing and cooldown. A separate test checks results.
- F-06 uses lane steering for the city-independent path.
- F-03c rejects v3 as the future version.
- F-09 tests corrupt data under the v2 key.
- F-07 uses an officer for the same crossing setback.

## Assumptions and limits
Final results finish an active turn or bypass the ordinary five-second cooldown. Both roles share one device wallet.
The cash rate applies to pickups. Transfers are separate. Version 1 archives and historical reports remain intact.
Headless SwiftShader is not a physical phone. Mobile 60 fps remains unverified. Vite warned about the main chunk size.
